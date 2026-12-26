import { uuid } from '../utils/crypto'
import { activityPlace, byDay, editable, extraTask, isUnplanned, samePlace } from '../engines/dailyReportRules'
import type { DailyWorkspace } from './dailyReports'
import type { VarianceDecision } from '../types/warehouse'
import {
  auditMaterialVariance,
  lowStockAlerts,
  prerequisiteAlerts,
  validateCheckout,
  stockAfter,
  shortageAmount,
  suggestedReorder,
} from '../engines/warehouseRules'
import type { DailyTaskLog } from '../types/dailyReport'
import type { JalaliDate } from '../types/project'
import { resourceForVolume } from '../engines/scheduler'
import { inspect, transaction, type Database } from './mockDb'
import type { Actor } from '../types/rbac'
import type { PurchaseRequest, WarehouseTransaction } from '../types/warehouse'
import type { MaterialAmount } from '../types/wbs'
import { requireStage, serial, stageOf } from '../engines/procurementRules'
import {
  extraAllocations,
  canSupply,
  getItem,
  getRequest,
  getTask,
  requireSupply,
  supplyChoices,
} from './supply'
import { operationalSchedule } from './schedule'

export function warehouseAlerts(db = inspect()) {
  const { items, wbs, today } = db
  const issued = operationalSchedule(db)
  const tasks = new Map(issued.map(({ task }) => [task.id, task]))
  const planned = issued.flatMap(({ task, timing }) => {
    const activity = wbs.find((w) => w.id === task.wbsItemId)
    if (activity?.kind !== 'activity' || task.progressPercent === 100) return []
    return [
      {
        taskId: task.id,
        projectId: task.projectId,
        startDate: timing.startDate,
        prerequisites: activity.prerequisites.map((rule) => resourceForVolume(rule, task.volume.value)),
      },
    ]
  })
  const alerts = prerequisiteAlerts(planned, today)
    .map((rule) => {
      const task = tasks.get(rule.taskId)!
      const resource =
        rule.kind === 'labor'
          ? rule.trade
          : (items.find((i) => i.projectId === rule.projectId && i.id === rule.itemId)?.name ?? rule.itemId)
      const activity = [task.name, task.spaceName?.trim()].filter(Boolean).join(' · ')
      return { ...rule, resource, activity, unitId: task.location.unitId }
    })
    .sort((a, b) => a.daysUntilStart - b.daysUntilStart)
  const shortages = alerts.flatMap((rule) => {
    if (rule.kind !== 'material' && rule.kind !== 'tool') return []
    const item = items.find((i) => i.projectId === rule.projectId && i.id === rule.itemId)
    if (!item) return []
    const issues = db.transactions.filter(
      (t) =>
        t.projectId === item.projectId &&
        t.type === 'OUT' &&
        t.taskId === rule.taskId &&
        t.unitId === rule.unitId &&
        (!t.floorId || t.floorId === tasks.get(rule.taskId)?.location.floorId) &&
        t.itemId === item.id,
    )
    const missing = shortageAmount(
      item,
      rule.quantity.value,
      issues.map((t) => t.quantity.value),
    )
    return missing > 0 ? [{ ...rule, missing }] : []
  })
  return {
    shortages,
    stock: lowStockAlerts(items),
    projectManager: alerts.filter((rule) => rule.notify === 'projectManager'),
    warehouseKeeper: alerts.filter((rule) => rule.notify === 'warehouseKeeper'),
  }
}
export function resourceReminders(actor: Actor) {
  const { role, projectId } = actor
  if (role !== 'projectManager' && role !== 'warehouseKeeper') return []
  const db = inspect()
  if (!canSupply(db, actor, role === 'projectManager' ? 'wbs.read' : 'warehouse.read')) return []
  return warehouseAlerts(db)[role].filter((r) => r.projectId === projectId)
}

function ledger(taskId: string) {
  const db = inspect()
  const { transactions, reports } = db
  const task =
    operationalSchedule(db).find((r) => r.task.id === taskId)?.task ??
    db.tasks.find((t) => t.id === taskId) ??
    extraAllocations(db).find((r) => r.task.id === taskId)?.task
  if (!task) throw new Error('فعالیت یافت نشد')
  return {
    task,
    transactions: transactions.filter((t) => t.type === 'OUT' && t.floorId === task.location.floorId),
    reports: reports.filter((r) => !editable(r.review)),
  }
}
export async function checkConsumption(
  log: Pick<DailyTaskLog, 'taskId' | 'location' | 'id' | 'materialsConsumed'>,
  date: JalaliDate,
) {
  return validateCheckout(ledger(log.taskId), log, date)
}
export async function reviewVariance(taskId: string, options: Parameters<typeof auditMaterialVariance>[1]) {
  return auditMaterialVariance(ledger(taskId), options)
}

export const wasteLimit = 5

export function varianceRows(data: DailyWorkspace, decisions: VarianceDecision[]) {
  const reports = data.reports.filter((r) => !editable(r.review))
  const extras = data.reports.flatMap((r) =>
    r.taskLogs.filter(isUnplanned).map((log) => ({
      ...extraTask(data.projectId, log),
      contractorId: log.contractorId,
      name: log.title ?? log.description,
      progressPercent: 0,
    })),
  )
  const tasks = [...data.tasks.map((row) => row.task), ...extras]
  return tasks.flatMap((task) => {
    const { floorId, unitId, spaceId } = task.location
    const transactions = data.transactions.filter(
      (t) => t.type === 'OUT' && t.taskId === task.id && t.floorId === floorId && t.unitId === unitId,
    )
    const entries = reports.flatMap((r) =>
      r.taskLogs
        .filter((l) => l.taskId === task.id && samePlace(l.location, task.location))
        .map((log) => ({ log, date: r.date, approved: r.review.status === 'approved' })),
    )
    const dates = [...transactions, ...entries].map((t) => t.date).sort((a, b) => byDay(a) - byDay(b))
    if (!dates.length) return []
    const latest = dates[dates.length - 1]!
    const done =
      task.progressPercent === 100 || entries.some((e) => e.approved && e.log.status === 'completed')
    const contractorId = task.contractorId || entries[0]?.log.contractorId || 'site'
    const contractor =
      entries[0]?.log.contractorName ||
      data.tasks.find((t) => t.task.id === task.id)?.contractor ||
      'نیروهای کارگاه'
    const place = activityPlace(data.places, task.location, 'spaceName' in task ? task.spaceName : undefined)
    const audit = auditMaterialVariance(
      { task, transactions, reports },
      {
        period: 'weekly',
        from: dates[0]!,
        to: latest,
        status: done ? 'completed' : 'in_progress',
        allowableWastePercent: wasteLimit,
      },
    )
    return audit.map((row) => {
      const history = decisions.filter(
        (d) =>
          d.projectId === data.projectId &&
          d.taskId === task.id &&
          d.floorId === floorId &&
          d.unitId === unitId &&
          d.spaceId === spaceId &&
          d.itemId === row.itemId,
      )
      const previous = history[history.length - 1]
      const resolution =
        row.requiresPmDecision &&
        previous?.contractorId === contractorId &&
        previous.unit === row.unit &&
        previous.issued === row.issued &&
        previous.reported === row.reported &&
        previous.threshold === wasteLimit
          ? previous
          : undefined
      return {
        ...row,
        floorId,
        spaceId,
        contractorId,
        contractor,
        place,
        activity: task.name,
        material: data.items.find((i) => i.id === row.itemId)?.name ?? row.itemId,
        threshold: wasteLimit,
        history,
        resolution,
        requiresPmDecision: row.requiresPmDecision && !resolution,
        id: JSON.stringify([data.projectId, floorId, unitId, spaceId, task.id, row.itemId]),
        version: JSON.stringify([contractorId, row.unit, row.issued, row.reported, previous?.id, wasteLimit]),
      }
    })
  })
}

export function openWarehouse(actor: Actor) {
  const db = inspect()
  requireSupply(db, actor, 'warehouse.read')
  const extras = extraAllocations(db)
  const all = supplyChoices(db, actor, extras)
  const extraIds = new Map(extras.map((r) => [r.task.id, r.open]))
  const choices = { ...all, tasks: all.tasks.filter((t) => !extraIds.has(t.value)) }
  const checkoutTasks = all.tasks.filter((t) => extraIds.get(t.value) !== false)
  const { projectId } = actor
  const items = db.items.filter((i) => i.projectId === projectId)
  const alerts = warehouseAlerts(db)
  const visible = canSupply(db, actor, 'procurement.read')
  const purchases = visible
    ? db.purchases.filter((p) => p.projectId === projectId && p.status !== 'received').reverse()
    : []
  function active(itemId: string, taskId?: string) {
    return purchases
      .filter(
        (p) => p.items.some((i) => i.itemId === itemId) && (!taskId || !p.taskId || p.taskId === taskId),
      )
      .map((p) => ({ code: p.code!, status: stageOf(p).short }))
  }
  const shortages = alerts.shortages
    .filter((r) => r.projectId === projectId)
    .map((r) => ({
      source: 'schedule' as const,
      itemId: r.itemId,
      taskId: r.taskId,
      neededBy: r.neededBy,
      days: r.daysUntilStart,
      missing: r.missing,
      required: r.quantity.value,
      location: choices.tasks.find((t) => t.value === r.taskId)?.label,
      item: getItem(db, actor, r.itemId),
      active: active(r.itemId, r.taskId),
    }))
  const stock = alerts.stock
    .filter((r) => r.projectId === projectId)
    .map((r) => {
      const item = getItem(db, actor, r.itemId)
      return {
        source: 'stock' as const,
        itemId: item.id,
        taskId: '',
        neededBy: db.today,
        missing: suggestedReorder(item),
        item,
        active: active(item.id),
      }
    })
  const movements = db.transactions
    .filter((t) => t.projectId === projectId)
    .reverse()
    .map((t) => {
      const task = t.type === 'OUT' && all.tasks.find((a) => a.value === t.taskId)
      const target =
        t.type === 'IN'
          ? t.purchaseRequestId
            ? db.purchases.find((p) => p.id === t.purchaseRequestId && p.projectId === projectId)?.code
            : 'ورود مستقل'
          : task
            ? task.label
            : t.unitId
      return {
        ...t,
        target: target ?? '—',
        item: items.find((i) => i.id === t.itemId)?.name ?? t.itemId,
        operator: db.users.find((u) => u.id === t.warehouseKeeperId)?.fullName ?? t.warehouseKeeperId,
      }
    })
  const sent = purchases
    .filter((p) => p.status === 'sent')
    .map((p) => ({
      value: p.id,
      ...(p.revision !== undefined && {revision: p.revision}),
      label:
        p.code +
        ' · ' +
        p.items.map((i) => items.find((row) => row.id === i.itemId)?.name ?? i.itemId).join('، '),
      vendor: p.vendorName,
      lines: p.items.map((i) => ({ ...i, name: items.find((row) => row.id === i.itemId)?.name ?? i.itemId })),
    }))
  return {
    choices,
    checkoutTasks,
    items,
    shortages,
    stock,
    movements,
    sent,
    openCount: visible ? purchases.length : null,
    todayCount: movements.filter((t) => t.date === db.today).length,
  }
}
export type WarehouseData = ReturnType<typeof openWarehouse>
export type StockAlert = WarehouseData['shortages' | 'stock'][number]

interface MovementInput {
  itemId: string
  quantity: number
  notes?: string
}
interface CheckoutInput extends MovementInput {
  floorId: string
  unitId: string
  taskId: string
  recipient: string
}

function record(
  db: Database,
  actor: Actor,
  amount: MaterialAmount,
  details:
    | ({ type: 'OUT' } & Pick<CheckoutInput, 'floorId' | 'taskId' | 'unitId' | 'recipient'>)
    | { type: 'IN'; purchaseRequestId?: string },
  notes?: string,
) {
  const item = getItem(db, actor, amount.itemId)
  item.onHand = stockAfter(item, amount, details.type)
  const row: WarehouseTransaction = {
    itemId: amount.itemId,
    quantity: { ...amount.quantity },
    ...details,
    id: uuid(),
    projectId: actor.projectId,
    date: db.today,
    documentNumber: serial(details.type, db.transactions.length + 1),
    warehouseKeeperId: actor.userId,
    ...(notes?.trim() && { notes: notes.trim() }),
  }
  db.transactions.push(row)
  return row
}
function line(db: Database, actor: Actor, input: MovementInput) {
  const item = getItem(db, actor, input.itemId)
  return { itemId: item.id, quantity: { value: input.quantity, unit: item.unit } }
}
export function checkOut(actor: Actor, input: CheckoutInput) {
  return transaction((db) => {
    requireSupply(db, actor, 'warehouse.update')
    const { floorId, unitId, taskId } = input
    const extra = extraAllocations(db).find(
      (r) => r.open && r.task.projectId === actor.projectId && r.task.id === taskId,
    )
    const task = extra?.task ?? getTask(db, actor, taskId)
    if (task.location.floorId !== floorId || task.location.unitId !== unitId)
      throw new Error('طبقه و واحد با فعالیت انتخاب‌شده مطابقت ندارند.')
    const recipient = input.recipient.trim()
    if (!recipient) throw new Error('نام تحویل‌گیرنده را وارد کنید.')
    return record(
      db,
      actor,
      line(db, actor, input),
      { type: 'OUT', floorId, unitId, taskId, recipient },
      input.notes,
    )
  })
}
export function checkIn(actor: Actor, input: MovementInput) {
  return transaction((db) => {
    requireSupply(db, actor, 'warehouse.update')
    return record(db, actor, line(db, actor, input), { type: 'IN' }, input.notes)
  })
}
export function receivePurchase(actor: Actor, id: string, notes = '') {
  return transaction((db) => {
    requireSupply(db, actor, 'warehouse.update')
    requireSupply(db, actor, 'procurement.read')
    const request = getRequest(db, actor, id)
    if (request.status === 'received') return request.receiptTransactionIds
    requireStage(request, 'sent')
    if (
      db.transactions.some(
        (t) => t.projectId === actor.projectId && t.type === 'IN' && t.purchaseRequestId === id,
      )
    )
      throw new Error('برای این درخواست قبلاً سند ورود ثبت شده است.')
    const receipt = (amount: MaterialAmount) =>
      record(db, actor, amount, { type: 'IN', purchaseRequestId: id }, notes).id
    const [first, ...rest] = request.items
    const receiptTransactionIds: [string, ...string[]] = [receipt(first), ...rest.map(receipt)]
    const received: PurchaseRequest = { ...request, status: 'received', receiptTransactionIds }
    db.purchases[db.purchases.indexOf(request)] = received
    return receiptTransactionIds
  })
}
