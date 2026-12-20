import { Decimal } from 'decimal.js'
import type { DailyReport, DailyTaskLog, ReportApprovals } from '../types/dailyReport'
import type { Approval, RoleKey } from '../types/rbac'
import type {
  ActualStatement,
  ContractorStatement,
  FinalStatement,
  StatementAmount,
  StatementDeduction,
} from '../types/statement'
import type { Quantity } from '../types/wbs'

export interface ContractRate {
  projectId: string
  contractorId: string
  taskId: string
  unit: string
  unitPriceRial: number
}

type BillingReport = Pick<DailyReport, 'projectId' | 'id' | 'review'> & {
  taskLogs: readonly Pick<DailyTaskLog, 'id' | 'contractorId' | 'taskId' | 'status' | 'quantity'>[]
}

type VirtualLine = Extract<ContractorStatement, { status: 'virtual' }> & { unitPriceRial: number | null }
type ActualInput = Pick<
  ActualStatement,
  'asBuiltDrawingUrl' | 'approval' | 'volume' | 'measuredDate' | 'sheetNumber' | 'remarks'
>
type Decision = { source: 'virtual' | 'actual' } | { source: 'manual'; volume: Quantity }

function signedBy(approval: Approval<RoleKey>, role: RoleKey) {
  return approval?.role === role && Boolean(approval.userId?.trim() && approval.signatureUrl?.trim()) &&
    /(?:Z|[+-]\d\d:\d\d)$/.test(approval.signedAt) && Number.isFinite(Date.parse(approval.signedAt))
}

function fullyApproved(approvals: ReportApprovals) {
  const roles = ['siteSupervisor', 'executiveManager', 'projectControlManager'] as const
  return approvals.length === 3 && new Set(approvals.map(a => a?.userId)).size === 3 && roles.every((role, i) => {
    const approval = approvals[i]!
    return signedBy(approval, role) &&
      (i === 0 || Date.parse(approval.signedAt) >= Date.parse(approvals[i - 1]!.signedAt))
  })
}

function safeRial(value: Decimal) {
  const rial = value.toNumber()
  if (!Number.isSafeInteger(rial)) throw new RangeError('Rial amount exceeds safe integer range')
  return rial
}

function amount(volume: Quantity, rate: number | null): StatementAmount {
  if (!Number.isFinite(volume.value) || volume.value < 0 || !volume.unit.trim()) {
    throw new RangeError('Invalid statement volume')
  }
  if (rate !== null && (!Number.isSafeInteger(rate) || rate < 0)) throw new RangeError('Invalid unit price')
  const amountRial = rate === null ? null
    : safeRial(new Decimal(volume.value).times(rate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP))
  return { volume, amountRial }
}

export function generateVirtualStatements(report: BillingReport, rates: readonly ContractRate[] = []): VirtualLine[] {
  const { projectId, review } = report
  if (review.status !== 'approved' || !fullyApproved(review.approvals)) return []
  const approvals = review.approvals
  const seen = new Set<string>()
  return report.taskLogs.filter(log => log.status === 'completed').map(log => {
    if (seen.has(log.id)) throw new Error('Duplicate task log: ' + log.id)
    seen.add(log.id)
    const matches = rates.filter(rate => rate.projectId === projectId &&
      rate.contractorId === log.contractorId && rate.taskId === log.taskId)
    if (matches.length > 1 || (matches[0] && matches[0].unit !== log.quantity.unit)) {
      throw new Error('Ambiguous rate or unit mismatch: ' + log.taskId)
    }
    const unitPriceRial = matches[0]?.unitPriceRial ?? null
    return {
      id: JSON.stringify([projectId, report.id, log.id]), projectId,
      contractorId: log.contractorId, taskId: log.taskId, status: 'virtual', unitPriceRial,
      virtual: {
        reportId: report.id, taskLogId: log.id, taskStatus: 'completed',
        approvals, issuedAt: approvals[2].signedAt, ...amount(log.quantity, unitPriceRial),
      },
    }
  })
}

export function compareStatementLine(line: VirtualLine, asBuilt: ActualInput) {
  if (!signedBy(asBuilt.approval, 'technicalOffice') || !asBuilt.asBuiltDrawingUrl.trim()) {
    throw new Error('Signed As-Built record required')
  }
  const virtual = line.virtual
  if (asBuilt.volume.unit !== virtual.volume.unit) throw new Error('As-Built unit mismatch')
  const actual: ActualStatement = { ...asBuilt, ...amount(asBuilt.volume, line.unitPriceRial) }
  const difference = new Decimal(actual.volume.value).minus(virtual.volume.value)
  return {
    actual,
    variance: {
      volume: { value: difference.toNumber(), unit: virtual.volume.unit },
      percent: virtual.volume.value === 0 ? null : difference.times(100).div(virtual.volume.value).toNumber(),
      amountRial: actual.amountRial === null || virtual.amountRial === null ? null
        : actual.amountRial - virtual.amountRial,
    },
  }
}

interface ReviewLine {
  line: VirtualLine
  asBuilt: ActualInput
  decision: Decision
}

export function reconcileStatement(entries: readonly ReviewLine[], approval: Approval<'projectManager'>) {
  if (!signedBy(approval, 'projectManager')) throw new Error('Project manager signature required')
  if (!entries.length) throw new Error('No statement lines')
  const { projectId, contractorId } = entries[0]!.line
  const seen = new Set<string>()
  const quantities = new Map<string, Decimal>()
  let priced = new Decimal(0)
  let unpricedCount = 0

  const lines = entries.map(({ line, asBuilt, decision }) => {
    if (line.contractorId !== contractorId || line.projectId !== projectId || seen.has(line.id)) {
      throw new Error('Duplicate line or mixed project/contractor')
    }
    seen.add(line.id)
    if (line.status !== 'virtual' || line.virtual.taskStatus !== 'completed' || !fullyApproved(line.virtual.approvals)) {
      throw new Error('Invalid virtual statement')
    }
    const { actual, variance } = compareStatementLine(line, asBuilt)
    if (Date.parse(approval.signedAt) < Math.max(Date.parse(actual.approval.signedAt),
      Date.parse(line.virtual.approvals[2].signedAt))) throw new Error('Premature final approval')

    const source = decision.source
    if (source !== 'virtual' && source !== 'actual' && source !== 'manual') throw new Error('Invalid decision')
    const volume = source === 'manual' ? decision.volume : source === 'actual' ? actual.volume : line.virtual.volume
    if (volume.unit !== actual.volume.unit) throw new Error('Manual unit mismatch')
    const selected = amount(volume, line.unitPriceRial)
    const final: FinalStatement = source === 'manual' ? { source, approval, adjustment: selected } : { source, approval }
    quantities.set(volume.unit, (quantities.get(volume.unit) ?? new Decimal(0)).plus(volume.value))
    if (selected.amountRial === null) unpricedCount++
    else priced = priced.plus(selected.amountRial)
    return { ...line, status: 'finalApproved' as const, actual, final, variance, selected }
  })
  const pricedSubtotalRial = safeRial(priced)
  return {
    projectId, contractorId, lines,
    volumes: Array.from(quantities, ([unit, value]) => ({ unit, value: value.toNumber() })),
    pricedSubtotalRial, unpricedCount, totalRial: unpricedCount ? null : pricedSubtotalRial,
  }
}

export interface StatementVariance {
  volume: Quantity
  percent: number | null
  amountRial: number | null
}

export type StatementStage = 'virtual' | 'actual' | 'discrepancy' | 'finalApproved'

export function lineVariance(statement: ContractorStatement): StatementVariance | null {
  if (statement.status === 'virtual') return null
  const { virtual, actual } = statement
  const diff = new Decimal(actual.volume.value).minus(virtual.volume.value)
  return {
    volume: { value: diff.toNumber(), unit: virtual.volume.unit },
    percent: virtual.volume.value === 0 ? null : diff.times(100).div(virtual.volume.value).toNumber(),
    amountRial:
      actual.amountRial === null || virtual.amountRial === null
        ? null
        : safeRial(new Decimal(actual.amountRial).minus(virtual.amountRial)),
  }
}

export function selectedStatementAmount(statement: ContractorStatement): StatementAmount {
  if (statement.status === 'finalApproved') {
    if (statement.final.source === 'manual') return statement.final.adjustment
    return statement.final.source === 'actual' ? statement.actual : statement.virtual
  }
  return statement.status === 'actual' ? statement.actual : statement.virtual
}

export function statementStage(statement: ContractorStatement): StatementStage {
  if (statement.status === 'finalApproved') return 'finalApproved'
  if (statement.status === 'virtual') return 'virtual'
  return new Decimal(statement.actual.volume.value).equals(statement.virtual.volume.value)
    ? 'actual'
    : 'discrepancy'
}

export interface StatementMetrics {
  virtualTotalRial: number
  actualTotalRial: number
  grossPayableRial: number
  deductionTotalRial: number
  netPayableRial: number
  isContractorDebtor: boolean
  virtualCount: number
  actualCount: number
  discrepancyCount: number
  finalizedCount: number
}

export function computeStatementMetrics(
  statements: readonly ContractorStatement[],
  deductions: readonly Pick<StatementDeduction, 'id' | 'amountRial'>[],
): StatementMetrics {
  let virtualSum = new Decimal(0)
  let actualSum = new Decimal(0)
  let grossSum = new Decimal(0)
  let deductionSum = new Decimal(0)
  let virtualCount = 0
  let actualCount = 0
  let discrepancyCount = 0
  let finalizedCount = 0

  for (const s of statements) {
    if (s.virtual.amountRial !== null) virtualSum = virtualSum.plus(s.virtual.amountRial)
    if (s.status !== 'virtual' && s.actual.amountRial !== null) {
      actualSum = actualSum.plus(s.actual.amountRial)
    }
    const chosen = selectedStatementAmount(s)
    if (chosen.amountRial !== null) grossSum = grossSum.plus(chosen.amountRial)
    const stage = statementStage(s)
    if (stage === 'virtual') virtualCount++
    else if (stage === 'actual') actualCount++
    else if (stage === 'discrepancy') discrepancyCount++
    else finalizedCount++
  }

  const seenDeductions = new Set<string>()
  for (const d of deductions) {
    if (seenDeductions.has(d.id)) continue
    seenDeductions.add(d.id)
    if (!Number.isSafeInteger(d.amountRial) || d.amountRial < 0) {
      throw new RangeError('Invalid deduction amount')
    }
    deductionSum = deductionSum.plus(d.amountRial)
  }

  const net = grossSum.minus(deductionSum)
  return {
    virtualTotalRial: safeRial(virtualSum),
    actualTotalRial: safeRial(actualSum),
    grossPayableRial: safeRial(grossSum),
    deductionTotalRial: safeRial(deductionSum),
    netPayableRial: safeRial(net),
    isContractorDebtor: net.isNegative(),
    virtualCount,
    actualCount,
    discrepancyCount,
    finalizedCount,
  }
}
