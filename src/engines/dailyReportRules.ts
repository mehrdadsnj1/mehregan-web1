import { Decimal } from 'decimal.js'
import type { DailyReport, DailyTaskLog, ReportReview } from '../types/dailyReport'
import type { JalaliDate, Project, ProjectTask, TaskLocation } from '../types/project'
import type { WarehouseTransaction } from '../types/warehouse'
import type { MasterWbsItem, WbsActivity } from '../types/wbs'
import { anchor } from './projectWizard'
import { checkoutBalances, validateCheckout, type Ledger } from './warehouseRules'
import { locationLookup, placeLabel, projectFloors, samePlace } from './taskLocations'
import { isActivity } from './wbsRules'
import { fa } from '../utils/persian'

export { samePlace } from './taskLocations'

export const photoLimit = 4
export const stages = {
  draft: { label: 'پیش‌نویس', tone: 'neutral' },
  returned: { label: 'نیازمند اصلاح', tone: 'danger' },
  submitted: { label: 'در انتظار مدیر اجرایی', tone: 'warning' },
  fieldApproved: { label: 'در انتظار کنترل پروژه', tone: 'gold' },
  approved: { label: 'تأیید نهایی', tone: 'success' },
} as const
export const editable = (review: ReportReview) => review.status === 'draft' || review.status === 'returned'
export const byDay = (date: JalaliDate) => Date.parse(anchor(date).iso)
export const weekday = (date: JalaliDate) =>
  new Intl.DateTimeFormat('fa-IR', { weekday: 'long', timeZone: 'UTC' }).format(byDay(date))

type ActivityChoice = Pick<WbsActivity, 'id' | 'name' | 'unit' | 'specialty'>
export interface Place extends TaskLocation {
  floor: string
  unit: string
  space: string
  label: string
  activities?: ActivityChoice[]
}

export function places(project: Project, wbs?: MasterWbsItem[]): Place[] {
  const locate = locationLookup(project)
  const items = new Map(
    wbs?.filter(isActivity).map(({ id, name, unit, specialty }) =>
      [id, { id, name, unit, specialty }] as const,
    ),
  )
  const types = new Map(project.unitTypes.map((t) => [
    t.id,
    t.spaces.map((s) => ({
      spaceId: s.id,
      ...(wbs && { activities: s.wbsItemIds.flatMap((id) => items.get(id) ?? []) }),
    })),
  ]))
  return projectFloors(project).flatMap((f) =>
    f.units.flatMap((u) => {
      const spaces = types.get(u.unitTypeId) ?? []
      return spaces.map((space) => {
        const location = { floorId: f.id, unitId: u.id, ...space }
        return { ...location, ...locate(location) }
      })
    }),
  )
}

export function activityPlace(places: Place[], location: TaskLocation, spaceName?: string) {
  const place = places.find((p) => samePlace(p, location))
  if (!spaceName?.trim()) return place?.label ?? fa(location.unitId)
  return placeLabel(place?.floor ?? location.floorId, place?.unit ?? location.unitId, spaceName)
}

export interface ReportContext {
  projectId: string
  tasks: { task: ProjectTask; start: JalaliDate; end: JalaliDate; trade: string; contractor: string }[]
  places: Place[]
  items: { id: string; name: string; unit: string }[]
  transactions: WarehouseTransaction[]
  reports: DailyReport[]
}

export function extraActivities(ctx: Pick<ReportContext, 'tasks' | 'places'>, location: TaskLocation) {
  const place = ctx.places.find((p) => samePlace(p, location))
  if (!place) return []
  if (place.activities) return place.activities
  // Earlier API responses only carry scheduled activities.
  return ctx.tasks.flatMap(({ task, trade }) =>
    task.source === 'wbs' && task.wbsItemId && samePlace(task.location, location)
      ? [{ id: task.wbsItemId, name: task.name, specialty: trade, unit: task.volume.unit }]
      : [],
  )
}

export function futureActivities(tasks: ReportContext['tasks'], report: DailyReport, location: TaskLocation) {
  const logged = new Set(report.taskLogs.map((log) => log.taskId))
  const today = byDay(report.date)
  return tasks
    .filter(
      ({ task, start }) =>
        samePlace(task.location, location) &&
        byDay(start) > today &&
        task.progressPercent < 100 &&
        !logged.has(task.id),
    )
    .map(({ task, start }) => ({ value: task.id, label: fa(task.name + ' · ' + start) }))
}

export function reportDocuments(transactions: WarehouseTransaction[], report: DailyReport) {
  const through = byDay(report.date)
  return transactions.filter((t) => {
    if (t.projectId !== report.projectId) return false
    if (t.type === 'IN') return byDay(t.date) === through
    return (
      byDay(t.date) <= through &&
      report.taskLogs.some(
        (log) =>
          log.taskId === t.taskId && log.location.floorId === t.floorId && log.location.unitId === t.unitId,
      )
    )
  })
}

export function extraTask(projectId: string, log: DailyTaskLog) {
  return { projectId, id: log.taskId, location: log.location, requiredMaterials: log.materialsConsumed }
}
export const isUnplanned = (log: DailyTaskLog) => log.source === 'extra' && log.taskId.startsWith('extra:')
export function taskLedger(ctx: ReportContext, log: DailyTaskLog): Ledger {
  const task = ctx.tasks.find((row) => row.task.id === log.taskId)?.task ?? extraTask(ctx.projectId, log)
  return {
    task,
    transactions: ctx.transactions.filter(
      (t) => t.type === 'OUT' && t.floorId === task.location.floorId && t.taskId === task.id,
    ),
    reports: ctx.reports.filter((r) => !editable(r.review)),
  }
}

function volumeBefore(task: ProjectTask, reports: DailyReport[], through: number, approvedHere = 0) {
  let approved = new Decimal(0),
    pending = new Decimal(0)
  for (const r of reports) {
    if (editable(r.review) || r.projectId !== task.projectId || byDay(r.date) > through) continue
    for (const log of r.taskLogs) {
      if (log.taskId !== task.id || !samePlace(task.location, log.location)) continue
      if (r.review.status === 'approved') approved = approved.plus(log.quantity.value)
      else pending = pending.plus(log.quantity.value)
    }
  }
  // A signed entry may already be included in the live Gantt percentage.
  const live =
    task.approvedQuantity !== undefined && task.progressPercent < 100
      ? new Decimal(task.approvedQuantity)
      : new Decimal(task.volume.value).mul(task.progressPercent).div(100)
  const official = live.minus(approvedHere)
  return Decimal.max(approved, official).plus(pending)
}

export function inspectActivity(ctx: ReportContext, log: DailyTaskLog, date: JalaliDate, approved = false) {
  const row = ctx.tasks.find((r) => r.task.id === log.taskId)
  const ledger = taskLedger(ctx, log)
  const balances = checkoutBalances(ledger, date)
  const amounts = log.materialsConsumed.filter(
    (m) => Number.isFinite(m.quantity.value) && m.quantity.value >= 0,
  )
  const required = row?.task.requiredMaterials ?? amounts
  const materials = [...new Set([...required, ...amounts].map((m) => m.itemId))].map((id) => {
    const amount = required.find((m) => m.itemId === id)
    const b = balances.find((m) => m.itemId === id)
    const item = ctx.items.find((i) => i.id === id)
    return {
      id,
      name: item?.name ?? id,
      unit: item?.unit ?? amount?.quantity.unit,
      required: amount?.quantity.value ?? 0,
      current: amounts.find((m) => m.itemId === id)?.quantity.value ?? 0,
      issued: b?.issued ?? 0,
      prior: b?.reported ?? 0,
      remaining: b?.remaining ?? 0,
    }
  })
  // Only posted reports enter the ledger. An editable log can never replace a posted log.
  const check = validateCheckout(
    { ...ledger, task: { ...ledger.task, requiredMaterials: required } },
    { ...log, id: '', materialsConsumed: amounts },
    date,
  )
  const previous = row
    ? volumeBefore(row.task, ctx.reports, byDay(date), approved ? log.quantity.value : 0)
    : new Decimal(0)
  const total = previous.plus(Number.isFinite(log.quantity.value) ? log.quantity.value : 0)
  const limit = row?.task.volume.value
  return {
    check,
    materials,
    previous: previous.toNumber(),
    total: total.toNumber(),
    limit,
    percent: limit ? Decimal.min(100, total.mul(100).div(limit)).toDecimalPlaces(1).toNumber() : 0,
    over: limit !== undefined && total.gt(limit),
  }
}
export type ActivityState = ReturnType<typeof inspectActivity>

function validNumber(n: number, max = Number.MAX_SAFE_INTEGER) {
  return Number.isFinite(n) && n > 0 && n <= max
}
function unique(ids: string[]) {
  return ids.every((id) => id.trim()) && new Set(ids).size === ids.length
}
function validateLog(ctx: ReportContext, log: DailyTaskLog, date: JalaliDate, submit: boolean) {
  const task = ctx.tasks.find((r) => r.task.id === log.taskId)?.task
  if (log.wbsItemId !== undefined) {
    const activity = extraActivities(ctx, log.location).find((a) => a.id === log.wbsItemId)
    if (task || !isUnplanned(log) || !activity || activity.unit !== log.quantity.unit)
      throw new Error('فعالیت مازاد یا واحد آن با فعالیت‌های انتخابی این فضا سازگار نیست.')
  }
  if (!task && (!isUnplanned(log) || !log.title?.trim())) throw new Error('عنوان یا شناسه فعالیت معتبر نیست.')
  if (log.source === 'extra' && !log.justification?.trim()) throw new Error('علت فعالیت مازاد را وارد کنید.')
  if (
    !ctx.places.some((p) => samePlace(p, log.location)) ||
    (task && !samePlace(task.location, log.location))
  )
    throw new Error('محل یا فعالیت گزارش با تخصیص انبار مطابقت ندارد')
  if (
    !validNumber(log.quantity.value) ||
    !log.quantity.unit.trim() ||
    (task && task.volume.unit !== log.quantity.unit)
  )
    throw new Error('مقدار کار باید مثبت و با واحد متره سازگار باشد.')
  if (
    !Number.isSafeInteger(log.workerCount) ||
    !validNumber(log.workerCount, 10000) ||
    !validNumber(log.hoursWorked, 24)
  )
    throw new Error('تعداد نیرو و ساعت کار (حداکثر ۲۴ ساعت) معتبر نیست.')
  if (!log.description.trim() || !log.trade.trim() || !log.contractorName.trim() || !log.contractorId.trim())
    throw new Error('شرح عملیات، تخصص و پیمانکار را تکمیل کنید.')
  if (
    !unique(log.materialsConsumed.map((m) => m.itemId)) ||
    log.materialsConsumed.some(
      (m) =>
        !validNumber(m.quantity.value) ||
        !ctx.items.some((i) => i.id === m.itemId && i.unit === m.quantity.unit),
    )
  )
    throw new Error('مقدار مثبت و واحد معتبر برای هر مصالح لازم است.')
  if (task && volumeBefore(task, ctx.reports, Infinity).plus(log.quantity.value).gt(task.volume.value))
    throw new Error('مجموع کار از مقدار متره بیشتر است.')
  if (!submit && log.status !== 'completed') return
  const { check } = inspectActivity(ctx, log, date)
  if (check.blocked) throw new Error(check.reason)
  if (task?.requiredMaterials.some((m) => !log.materialsConsumed.some((a) => a.itemId === m.itemId)))
    throw new Error('مصرف واقعی تمام مصالح مورد نیاز را وارد کنید.')
  // Backdating must not leave a later posted day overdrawn.
  const ledger = taskLedger(ctx, log)
  for (const r of ledger.reports) {
    if (byDay(r.date) <= byDay(date) || !r.taskLogs.some((l) => l.taskId === log.taskId)) continue
    const later = validateCheckout(ledger, { ...log, id: '' }, r.date)
    if (later.blocked) throw new Error(later.reason)
  }
}

export function validateDailyReport(ctx: ReportContext, report: DailyReport, submit: boolean) {
  if (submit && !report.taskLogs.length) throw new Error('حداقل یک فعالیت ثبت کنید.')
  if (!unique(report.taskLogs.map((l) => l.id)) || !unique(report.taskLogs.map((l) => l.taskId)))
    throw new Error('فعالیت تکراری در گزارش روزانه مجاز نیست.')
  for (const log of report.taskLogs) validateLog(ctx, log, report.date, submit)
  if (report.media.length > photoLimit || !unique(report.media.map((m) => m.id)))
    throw new Error('حداکثر ۴ تصویر در هر گزارش مجاز است.')
  for (const m of report.media) {
    if (
      !ctx.places.some((p) => samePlace(p, m.location)) ||
      (m.taskId && !report.taskLogs.some((l) => l.taskId === m.taskId && samePlace(l.location, m.location)))
    )
      throw new Error('محل تصویر با فعالیت مطابقت ندارد.')
  }
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/
  if (
    !unique(report.attendance.map((a) => a.workerId)) ||
    report.attendance.some(
      (a) =>
        !a.name.trim() ||
        !time.test(a.arrivalTime) ||
        !time.test(a.departureTime) ||
        a.departureTime <= a.arrivalTime ||
        (a.leftEarly && !a.reason?.trim()),
    )
  )
    throw new Error('نام، ساعت حضور و علت خروج زودهنگام را بررسی کنید.')
  if (
    report.workerActivities.some(
      (a) =>
        !report.attendance.some((w) => w.workerId === a.workerId) ||
        !ctx.places.some((p) => samePlace(p, a.location)) ||
        !validNumber(a.quantity.value) ||
        !a.description.trim() ||
        !a.quantity.unit.trim(),
    )
  )
    throw new Error('فعالیت و محل کار نیروها را بررسی کنید.')
  if (!report.issues.none && !report.issues.items.every((i) => i.trim()))
    throw new Error('شرح مانع را وارد کنید.')
}
