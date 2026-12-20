import { Decimal } from 'decimal.js'
import { isValidJalaaliDate, j2d } from 'jalaali-js'
import type { DailyReport, DailyTaskLog } from '../types/dailyReport'
import type { JalaliDate, ProjectTask } from '../types/project'
import type { InventoryItem, MaterialVariance, WarehouseAlert, WarehouseTransaction } from '../types/warehouse'
import type { MasterWbsResourceRule, MaterialAmount } from '../types/wbs'

function day(date: JalaliDate) {
  const [year, month, dateOfMonth] = date.split('/').map(Number) as [number, number, number]
  if (!date.match(/^\d+\/\d+\/\d+$/) || !isValidJalaaliDate(year, month, dateOfMonth)) {
    throw new RangeError('Invalid Jalali date: ' + date)
  }
  return j2d(year, month, dateOfMonth)
}

type Consumption = Pick<DailyTaskLog, 'id' | 'taskId' | 'location' | 'materialsConsumed'>

export interface Ledger {
  task: Pick<ProjectTask, 'projectId' | 'id' | 'location' | 'requiredMaterials'>
  transactions: readonly WarehouseTransaction[]
  reports: readonly (Pick<DailyReport, 'projectId' | 'date'> & { taskLogs: readonly Consumption[] })[]
}

function matches(task: Ledger['task'], log: Consumption) {
  return task.id === log.taskId && task.location.unitId === log.location.unitId &&
    task.location.floorId === log.location.floorId && task.location.spaceId === log.location.spaceId
}

// Only a same-day resubmission replaces a posted log. Earlier days always count.
function balances({ task, transactions, reports }: Ledger, to: JalaliDate, from?: JalaliDate, current?: Consumption) {
  const start = from ? day(from) : -Infinity
  const end = day(to)
  if (start > end) throw new RangeError('Invalid audit range')
  const included = (date: JalaliDate) => {
    const value = day(date)
    return start <= value && value <= end
  }
  const totals = new Map<string, { unit: string; issued: Decimal; reported: Decimal }>()
  function add({ itemId, quantity }: MaterialAmount, field: 'issued' | 'reported' | 'required') {
    if (!Number.isFinite(quantity.value) || quantity.value < 0) throw new RangeError('Invalid material quantity')
    const row = totals.get(itemId) ?? { unit: quantity.unit, issued: new Decimal(0), reported: new Decimal(0) }
    if (row.unit !== quantity.unit) throw new Error('Material unit mismatch: ' + itemId)
    if (field !== 'required') row[field] = row[field].plus(quantity.value)
    totals.set(itemId, row)
  }
  if (current) {
    for (const material of task.requiredMaterials) add(material, 'required')
    for (const material of current.materialsConsumed) add(material, 'reported')
  }
  const transactionIds = new Set<string>()
  for (const tx of transactions) {
    if (tx.type !== 'OUT' || tx.projectId !== task.projectId || tx.taskId !== task.id ||
        tx.unitId !== task.location.unitId || (tx.floorId && tx.floorId !== task.location.floorId) || !included(tx.date)) continue
    if (transactionIds.has(tx.id)) throw new Error('Duplicate checkout: ' + tx.id)
    transactionIds.add(tx.id)
    add(tx, 'issued')
  }
  for (const report of reports) {
    if (report.projectId !== task.projectId || !included(report.date)) continue
    for (const log of report.taskLogs) {
      if (!matches(task, log) || (current?.id === log.id && day(report.date) === end)) continue
      for (const material of log.materialsConsumed) add(material, 'reported')
    }
  }
  return totals
}

export function checkoutBalances(ledger: Ledger, asOf: JalaliDate) {
  return Array.from(balances(ledger, asOf), ([itemId, row]) => ({
    itemId, unit: row.unit, issued: row.issued.toNumber(), reported: row.reported.toNumber(),
    remaining: row.issued.minus(row.reported).toNumber(),
  }))
}

export function validateCheckout(ledger: Ledger, current: Consumption, asOf: JalaliDate) {
  if (!matches(ledger.task, current)) {
    return { blocked: true, reason: 'محل یا فعالیت گزارش با تخصیص انبار مطابقت ندارد' } as const
  }
  const totals = balances(ledger, asOf, undefined, current)
  const missing: string[] = []
  const insufficient: string[] = []
  for (const [itemId, row] of totals) {
    if (row.issued.isZero()) missing.push(itemId)
    else if (row.issued.lt(row.reported)) insufficient.push(itemId)
  }
  if (missing.length) {
    return { blocked: true, reason: 'منابع مصرفی از انبار خروج نشده است', itemIds: missing } as const
  }
  if (insufficient.length) {
    return { blocked: true, reason: 'مقدار خروجی انبار کمتر از مصرف گزارش‌شده است', itemIds: insufficient } as const
  }
  return { blocked: false, reason: null } as const
}

interface PrerequisiteTask {
  projectId: string
  taskId: string
  startDate: JalaliDate
  prerequisites: readonly MasterWbsResourceRule[]
}

export function prerequisiteAlerts(tasks: readonly PrerequisiteTask[], today: JalaliDate) {
  const now = day(today)
  return tasks.flatMap(({ projectId, taskId, startDate, prerequisites }) => {
    const daysUntilStart = day(startDate) - now
    return prerequisites.flatMap(rule => {
      if (!Number.isSafeInteger(rule.leadTimeDays) || rule.leadTimeDays < 0) {
        throw new RangeError('Invalid lead time')
      }
      if (rule.kind === 'activity' || daysUntilStart < 0 || daysUntilStart > rule.leadTimeDays) return []
      return [{ ...rule, projectId, taskId, neededBy: startDate, daysUntilStart }]
    })
  })
}

export function lowStockAlerts(items: readonly InventoryItem[]): WarehouseAlert[] {
  return items.filter(item => item.onHand <= 0 || item.onHand <= item.reorderThreshold)
    .map(item => ({
      projectId: item.projectId, itemId: item.id,
      kind: item.onHand <= 0 ? 'outOfStock' : 'lowStock', reorderRequested: null,
    }))
}

interface AuditOptions extends Pick<MaterialVariance, 'period' | 'from' | 'to'> {
  status: 'in_progress' | 'completed'
  allowableWastePercent: number
}

export function auditMaterialVariance(ledger: Ledger, options: AuditOptions) {
  const { period, from, to, status, allowableWastePercent } = options
  if (!(allowableWastePercent >= 0 && allowableWastePercent <= 100)) throw new RangeError('Invalid waste limit')
  const { projectId, id: taskId, location } = ledger.task
  return Array.from(balances(ledger, to, from), ([itemId, { unit, issued, reported }]) => {
    const difference = issued.minus(reported)
    const percent = issued.isZero() ? null : difference.times(100).div(issued)
    const classification = status === 'in_progress' ? 'in_progress'
      : difference.isZero() ? 'matched'
      : difference.gt(0) && percent && percent.lte(allowableWastePercent) ? 'allowable_waste'
      : 'discrepancy'
    return {
      projectId, taskId, unitId: location.unitId, itemId, unit, period, from, to, status,
      issued: issued.toNumber(), reported: reported.toNumber(), variance: difference.toNumber(),
      variancePercent: percent?.toNumber() ?? null, classification,
      requiresPmDecision: classification === 'discrepancy',
    } as const
  })
}

export function stockAfter(item: InventoryItem, amount: MaterialAmount, direction: 'IN' | 'OUT') {
  const { value, unit } = amount.quantity
  if (item.id !== amount.itemId || unit !== item.unit || !Number.isFinite(value) || value <= 0)
    throw new Error('مقدار مثبت و واحد متناسب با کالا لازم است.')
  const result = new Decimal(item.onHand).plus(direction === 'IN' ? value : -value)
  if (result.isNegative()) throw new Error('مقدار خروج بیشتر از موجودی انبار است.')
  if (!Number.isFinite(result.toNumber())) throw new Error('مقدار خارج از محدوده مجاز است.')
  return result.toNumber()
}

export function shortageAmount(item: InventoryItem, required: number, issued: number[]) {
  const remaining = issued.reduce((value, qty) => value.minus(qty), new Decimal(required))
  return Decimal.max(0, remaining.minus(item.onHand)).toNumber()
}

export function suggestedReorder(item: InventoryItem) {
  return Decimal.max(1, new Decimal(item.reorderThreshold).minus(item.onHand)).toNumber()
}
