import { Decimal } from 'decimal.js'
import { isValidJalaaliDate } from 'jalaali-js'
import { latinDigits } from '../utils/persian'
import {
  compareStatementLine,
  computeStatementMetrics,
  generateVirtualStatements,
  lineVariance,
  reconcileStatement,
  selectedStatementAmount,
  statementStage,
} from '../engines/billing'
import type { DailyReport, DailyTaskLog } from '../types/dailyReport'
import type { JalaliDate } from '../types/project'
import type { Actor, RoleKey } from '../types/rbac'
import type { ContractorStatement, StatementDeduction } from '../types/statement'
import { inspect, reviewTransaction, type Database } from './mockDb'
import { canSupply, requireSupply } from './supply'

export function applyVirtualStatements(db: Database, report: DailyReport, completed: DailyTaskLog[]) {
  const lines = generateVirtualStatements({ ...report, taskLogs: completed }, db.rates)
  if (lines.length !== completed.length) throw new Error('امضاهای صورت‌وضعیت کامل نیست.')
  for (const line of lines) {
    const index = db.statements.findIndex(
      (s) =>
        s.id === line.id ||
        (s.projectId === line.projectId && s.contractorId === line.contractorId && s.taskId === line.taskId),
    )
    const previous = db.statements[index]
    if (!previous) db.statements.push({ ...line, revision: 0 })
    else if (previous.status === 'virtual' && previous.id === line.id)
      db.statements[index] = { ...line, revision: previous.revision ?? 0 }
    else throw new Error('برای این فعالیت صورت‌وضعیت دیگری ثبت شده است.')
  }
}

function signature<R extends RoleKey>(
  db: Database,
  userId: string,
  role: R,
  minTimestampMs = 0,
  remark?: string,
) {
  const user = db.users.find((u) => u.id === userId)!
  const nowMs = Date.now()
  const signedAt = new Date(Math.max(nowMs, minTimestampMs + 1000)).toISOString()
  return {
    userId,
    role,
    signedAt,
    signatureUrl: user.signatureUrl || '/demo/signatures/' + userId,
    ...(remark?.trim() ? { remark: remark.trim() } : {}),
  }
}

function validJalali(value: string): value is JalaliDate {
  if (!/^\d+\/\d+\/\d+$/.test(value)) return false
  const [y, m, d] = value.split('/').map(Number) as [number, number, number]
  return isValidJalaaliDate(y, m, d)
}

function floorLabelOf(db: Database, projectId: string, floorId: string) {
  const project = db.projects.find((p) => p.id === projectId)
  for (const group of project?.floorGroups ?? []) {
    const floor = group.floors.find((f) => f.id === floorId)
    if (floor) return floor.label || `طبقه ${floor.number}`
  }
  return floorId
}

function unitLabelOf(db: Database, projectId: string, floorId: string, unitId: string) {
  const project = db.projects.find((p) => p.id === projectId)
  for (const group of project?.floorGroups ?? []) {
    const floor = group.floors.find((f) => f.id === floorId)
    const unit = floor?.units.find((u) => u.id === unitId)
    if (unit) return unit.label
  }
  return unitId
}

export function openStatements(actor: Actor): ReturnType<typeof statementWorkspace> & {revision?: number} {
  return statementWorkspace(actor)
}

function statementWorkspace(actor: Actor) {
  const db = inspect()
  requireSupply(db, actor, 'statements.read')
  const { projectId } = actor
  const userName = (id?: string) => db.users.find((u) => u.id === id)?.fullName ?? id ?? '—'

  const projectStatements = db.statements.filter((s) => s.projectId === projectId)
  const projectDeductions = db.statementDeductions.filter((d) => d.projectId === projectId)
  const pmDeductionDecisions = db.varianceDecisions.filter(
    (d) => d.projectId === projectId && d.decision === 'deductFromStatement',
  )

  const deductions = pmDeductionDecisions.map((vd) => {
    const record = projectDeductions.find((d) => d.varianceDecisionId === vd.id) ?? null
    const contractor = db.contractors.find((c) => c.id === vd.contractorId)
    const task = db.tasks.find((t) => t.id === vd.taskId)
    const item = db.items.find((i) => i.id === vd.itemId)
    const floorLabel = floorLabelOf(db, projectId, vd.floorId)
    const unitLabel = unitLabelOf(db, projectId, vd.floorId, vd.unitId)
    return {
      varianceDecisionId: vd.id,
      contractorId: vd.contractorId,
      contractorName: contractor?.name ?? vd.contractorId,
      taskId: vd.taskId,
      activityName: task?.name ?? vd.taskId,
      placeLabel: `${floorLabel} · ${unitLabel}`,
      itemId: vd.itemId,
      materialName: item?.name ?? vd.itemId,
      unit: vd.unit,
      issued: vd.issued,
      reported: vd.reported,
      variance: vd.variance,
      variancePercent: vd.variancePercent,
      through: vd.through,
      explanation: vd.explanation,
      pmName: userName(vd.approval.userId),
      pmSignedAt: vd.approval.signedAt,
      deduction: record,
      amountRial: record ? record.amountRial : null,
      isConfirmed: Boolean(record),
      isLocked: Boolean(record?.lockedByStatementId),
      lockedByStatementId: record?.lockedByStatementId,
      confirmedByName: record ? userName(record.confirmedBy) : null,
    }
  })

  const rows = projectStatements.map((s) => {
    const contractor = db.contractors.find((c) => c.id === s.contractorId)
    const task = db.tasks.find((t) => t.id === s.taskId)
    const wbs = task?.source === 'wbs' ? db.wbs.find((w) => w.id === task.wbsItemId) : undefined
    const floorId = task?.location.floorId ?? ''
    const unitId = task?.location.unitId ?? ''
    const floorLabel = floorId ? floorLabelOf(db, projectId, floorId) : '—'
    const unitLabel = unitId ? unitLabelOf(db, projectId, floorId, unitId) : '—'
    const linkedDeductions = deductions.filter(
      (d) =>
        (s.status === 'finalApproved' && s.final.deductionIds?.includes(d.deduction?.id ?? '')) ||
        (d.contractorId === s.contractorId &&
          d.taskId === s.taskId &&
          (!d.lockedByStatementId || d.lockedByStatementId === s.id)),
    )
    const unpricedDeductionCount = linkedDeductions.filter((d) => !d.isConfirmed).length
    const confirmedDeductionRial = linkedDeductions.reduce(
      (acc, d) => acc + (d.amountRial ?? 0),
      0,
    )
    const selected = selectedStatementAmount(s)
    const lineNetPayableRial =
      s.status === 'finalApproved' && typeof s.final.netPayableRial === 'number'
        ? s.final.netPayableRial
        : selected.amountRial === null
          ? null
          : selected.amountRial - confirmedDeductionRial

    return {
      statement: { ...s, revision: s.revision ?? 0 },
      stage: statementStage(s),
      variance: lineVariance(s),
      selected,
      contractorName: contractor?.name ?? s.contractorId,
      trade: contractor?.trade ?? '—',
      specialty: wbs?.kind === 'activity' ? (wbs.specialty ?? contractor?.trade ?? 'عمومی') : (contractor?.trade ?? 'عمومی'),
      wbsCode: wbs?.code ?? '—',
      activityName: task?.name ?? s.taskId,
      floorId,
      floorLabel,
      unitId,
      unitLabel,
      placeLabel: floorId && unitId ? `${floorLabel} · ${unitLabel}` : '—',
      linkedDeductions,
      unpricedDeductionCount,
      confirmedDeductionRial,
      lineNetPayableRial,
      signatures: {
        supervisor: userName(s.virtual.approvals[0]?.userId),
        executive: userName(s.virtual.approvals[1]?.userId),
        control: userName(s.virtual.approvals[2]?.userId),
        technicalOffice: s.status !== 'virtual' ? userName(s.actual.approval.userId) : null,
        projectManager: s.status === 'finalApproved' ? userName(s.final.approval.userId) : null,
      },
    }
  })

  const confirmedDeductions = projectDeductions.map((d) => ({ id: d.id, amountRial: d.amountRial }))
  const metrics = computeStatementMetrics(projectStatements, confirmedDeductions)

  const contractorIds = new Set([
    ...rows.map((r) => r.statement.contractorId),
    ...deductions.map((d) => d.contractorId),
  ])
  const contractors = db.contractors
    .filter((c) => contractorIds.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, trade: c.trade }))

  const floors = Array.from(
    new Map(rows.filter((r) => r.floorId).map((r) => [r.floorId, r.floorLabel])),
    ([id, label]) => ({ id, label }),
  )
  const specialties = [...new Set(rows.map((r) => r.specialty).filter(Boolean))]

  return {
    projectId,
    projectName: db.projects.find((p) => p.id === projectId)?.name ?? '',
    today: db.today,
    rows,
    deductions,
    metrics,
    contractors,
    floors,
    specialties,
    permissions: {
      canEditAsBuilt: actor.role === 'technicalOffice' && canSupply(db, actor, 'statements.update'),
      canFinalize: actor.role === 'projectManager' && canSupply(db, actor, 'statements.approve'),
      canEditDeduction:
        (actor.role === 'technicalOffice' && canSupply(db, actor, 'statements.update')) ||
        (actor.role === 'projectManager' && canSupply(db, actor, 'statements.approve')),
    },
  }
}

export type StatementsWorkspace = ReturnType<typeof openStatements>
export type StatementRow = StatementsWorkspace['rows'][number]
export type DeductionRow = StatementsWorkspace['deductions'][number]

export interface AsBuiltInput {
  statementId: string
  revision: number
  volumeValue: number
  measuredDate: string
  sheetNumber: string
  asBuiltDrawingUrl?: string
  remarks?: string
}

export function recordAsBuilt(actor: Actor, input: AsBuiltInput) {
  return reviewTransaction((db) => {
    if (actor.role !== 'technicalOffice')
      throw new Error('فقط دفتر فنی مجاز به ثبت یا ویرایش برداشت واقعی (As-Built) است.')
    requireSupply(db, actor, 'statements.update')
    const index = db.statements.findIndex(
      (s) => s.id === input.statementId && s.projectId === actor.projectId,
    )
    const current = db.statements[index]
    if (!current) throw new Error('ردیف صورت‌وضعیت یافت نشد.')
    if (current.status === 'finalApproved')
      throw new Error('این صورت‌وضعیت تأیید نهایی و قفل شده است و قابل ویرایش نیست.')
    if ((current.revision ?? 0) !== input.revision)
      throw new Error('این ردیف تغییر کرده است. لطفاً صفحه را بازخوانی کنید.')
    if (!Number.isFinite(input.volumeValue) || input.volumeValue < 0)
      throw new Error('مقدار برداشت واقعی باید عدد غیرمنفی معتبر باشد.')
    const measuredDate = latinDigits(input.measuredDate.trim())
    if (!validJalali(measuredDate)) throw new Error('تاریخ برداشت شمسی معتبر نیست.')
    const sheetNumber = input.sheetNumber.trim()
    const drawingUrl =
      input.asBuiltDrawingUrl?.trim() || (sheetNumber ? `/as-built/${sheetNumber}` : '')
    if (!sheetNumber && !drawingUrl)
      throw new Error('شماره برگه برداشت یا مرجع نقشه As-Built الزامی است.')

    const virtualLine: Extract<ContractorStatement, { status: 'virtual' }> & {
      unitPriceRial: number | null
    } = {
      id: current.id,
      projectId: current.projectId,
      contractorId: current.contractorId,
      taskId: current.taskId,
      unitPriceRial: current.unitPriceRial ?? null,
      status: 'virtual',
      virtual: current.virtual,
    }
    const minTs = Date.parse(current.virtual.approvals[2].signedAt)
    const approval = signature(db, actor.userId, 'technicalOffice', minTs, input.remarks)
    const { actual } = compareStatementLine(virtualLine, {
      volume: { value: input.volumeValue, unit: current.virtual.volume.unit },
      asBuiltDrawingUrl: drawingUrl,
      approval,
      measuredDate,
      ...(sheetNumber ? { sheetNumber } : {}),
      ...(input.remarks?.trim() ? { remarks: input.remarks.trim() } : {}),
    })
    const updated: ContractorStatement = {
      ...virtualLine,
      revision: input.revision + 1,
      status: 'actual',
      actual,
    }
    db.statements[index] = updated
    return updated
  })
}

export interface DeductionInput {
  varianceDecisionId: string
  amountRial: number
  remarks?: string
}

export function upsertStatementDeduction(actor: Actor, input: DeductionInput) {
  return reviewTransaction((db) => {
    const allowedTechnical =
      actor.role === 'technicalOffice' && canSupply(db, actor, 'statements.update')
    const allowedPm = actor.role === 'projectManager' && canSupply(db, actor, 'statements.approve')
    if (!allowedTechnical && !allowedPm)
      throw new Error('فقط دفتر فنی یا مدیر پروژه مجاز به ثبت مبلغ کسر مصالح هستند.')
    if (!Number.isSafeInteger(input.amountRial) || input.amountRial < 0)
      throw new Error('مبلغ کسر باید عدد صحیح غیرمنفی (ریال) باشد.')
    const decision = db.varianceDecisions.find(
      (d) =>
        d.id === input.varianceDecisionId &&
        d.projectId === actor.projectId &&
        d.decision === 'deductFromStatement',
    )
    if (!decision) throw new Error('حکم کسر از صورت‌وضعیت در سوابق مغایرت یافت نشد.')

    const existingIndex = db.statementDeductions.findIndex(
      (d) => d.varianceDecisionId === decision.id && d.projectId === actor.projectId,
    )
    const existing = db.statementDeductions[existingIndex]
    if (existing?.lockedByStatementId)
      throw new Error('این کسر مصالح در صورت‌وضعیت نهایی قفل شده و قابل ویرایش نیست.')

    const record: StatementDeduction = {
      id: existing?.id ?? crypto.randomUUID(),
      projectId: actor.projectId,
      varianceDecisionId: decision.id,
      contractorId: decision.contractorId,
      taskId: decision.taskId,
      amountRial: input.amountRial,
      confirmedBy: actor.userId,
      confirmedRole: actor.role as 'technicalOffice' | 'projectManager',
      confirmedAt: new Date().toISOString(),
      ...(input.remarks?.trim() ? { remarks: input.remarks.trim() } : {}),
    }
    if (existingIndex >= 0) db.statementDeductions[existingIndex] = record
    else db.statementDeductions.push(record)
    return record
  })
}

export interface FinalizeItemInput {
  statementId: string
  revision: number
  decision: { source: 'virtual' | 'actual' } | { source: 'manual'; value: number }
}

export interface FinalizeInput {
  items: FinalizeItemInput[]
  remarks?: string
}

export function finalizeStatements(actor: Actor, input: FinalizeInput) {
  return reviewTransaction((db) => {
    if (actor.role !== 'projectManager')
      throw new Error('فقط مدیر پروژه مجاز به تأیید نهایی و قفل صورت‌وضعیت است.')
    requireSupply(db, actor, 'statements.approve')
    if (!input.items.length) throw new Error('حداقل یک ردیف برای تأیید نهایی انتخاب کنید.')

    const seenIds = new Set<string>()
    let maxTimestamp = 0
    const targets = input.items.map((item) => {
      if (seenIds.has(item.statementId)) throw new Error('ردیف تکراری در درخواست تأیید نهایی وجود دارد.')
      seenIds.add(item.statementId)
      const index = db.statements.findIndex(
        (s) => s.id === item.statementId && s.projectId === actor.projectId,
      )
      const statement = db.statements[index]
      if (!statement) throw new Error('ردیف صورت‌وضعیت یافت نشد.')
      if (statement.status === 'finalApproved')
        throw new Error('این صورت‌وضعیت قبلاً تأیید نهایی و قفل شده است.')
      if (statement.status !== 'actual')
        throw new Error('ابتدا باید برداشت واقعی دفتر فنی (As-Built) ثبت شود.')
      if ((statement.revision ?? 0) !== item.revision)
        throw new Error('اطلاعات صورت‌وضعیت تغییر کرده است. لطفاً صفحه را بازخوانی کنید.')
      maxTimestamp = Math.max(
        maxTimestamp,
        Date.parse(statement.virtual.approvals[2].signedAt),
        Date.parse(statement.actual.approval.signedAt),
      )
      return { index, statement, item }
    })

    const contractorId = targets[0]!.statement.contractorId
    if (targets.some((t) => t.statement.contractorId !== contractorId))
      throw new Error('تأیید نهایی دسته‌ای باید مربوط به یک پیمانکار باشد.')

    const pmApproval = signature(db, actor.userId, 'projectManager', maxTimestamp, input.remarks)
    const entries = targets.map(({ statement, item }) => {
      const virtualLine: Extract<ContractorStatement, { status: 'virtual' }> & {
        unitPriceRial: number | null
      } = {
        id: statement.id,
        projectId: statement.projectId,
        contractorId: statement.contractorId,
        taskId: statement.taskId,
        unitPriceRial: statement.unitPriceRial ?? null,
        status: 'virtual',
        virtual: statement.virtual,
      }
      const decision =
        item.decision.source === 'manual'
          ? {
              source: 'manual' as const,
              volume: { value: item.decision.value, unit: statement.virtual.volume.unit },
            }
          : { source: item.decision.source }
      return { line: virtualLine, asBuilt: statement.actual, decision }
    })

    const reconciled = reconcileStatement(entries, pmApproval)
    const finalized: ContractorStatement[] = []

    for (let i = 0; i < targets.length; i++) {
      const { index, statement, item } = targets[i]!
      const resultLine = reconciled.lines[i]!
      // Lock matching unlocked confirmed deductions once so they can never be double-deducted.
      const matchingDeductions = db.statementDeductions.filter(
        (d) =>
          d.projectId === actor.projectId &&
          d.contractorId === statement.contractorId &&
          d.taskId === statement.taskId &&
          !d.lockedByStatementId,
      )
      let deductionSum = new Decimal(0)
      const deductionIds: string[] = []
      for (const d of matchingDeductions) {
        d.lockedByStatementId = statement.id
        deductionIds.push(d.id)
        deductionSum = deductionSum.plus(d.amountRial)
      }
      const deductionTotalRial = deductionSum.toNumber()
      const selectedRial = resultLine.selected.amountRial
      const netPayableRial =
        selectedRial === null
          ? undefined
          : new Decimal(selectedRial).minus(deductionSum).toNumber()

      const locked: ContractorStatement = {
        id: statement.id,
        revision: item.revision + 1,
        projectId: statement.projectId,
        contractorId: statement.contractorId,
        taskId: statement.taskId,
        unitPriceRial: statement.unitPriceRial ?? null,
        status: 'finalApproved',
        virtual: statement.virtual,
        actual: statement.actual,
        final: {
          ...resultLine.final,
          finalizedAtJalali: db.today,
          deductionIds,
          deductionTotalRial,
          ...(typeof netPayableRial === 'number' ? { netPayableRial } : {}),
          ...(input.remarks?.trim() ? { remarks: input.remarks.trim() } : {}),
        },
      }
      db.statements[index] = locked
      finalized.push(locked)
    }
    return finalized
  })
}
