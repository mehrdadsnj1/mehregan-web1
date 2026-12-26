import { uuid } from '../utils/crypto'
import { cloneData } from '../utils/browser'
import {
  byDay,
  editable,
  extraActivities,
  isUnplanned,
  places,
  reportDocuments,
  samePlace,
  validateDailyReport,
  weekday,
} from '../engines/dailyReportRules'
import { anchor } from '../engines/projectWizard'
import type { DailyReport } from '../types/dailyReport'
import type { Actor } from '../types/rbac'
import type { JalaliDate } from '../types/project'
import { inspect, transaction, type Database } from './mockDb'
import { requireSupply } from './supply'
import { operationalSchedule } from './schedule'
import { reportSchema } from './backupSchema'

export function dailyWorkspace(db: Database, actor: Actor) {
  requireSupply(db, actor, 'dailyReports.read')
  const { projectId } = actor
  const project = db.projects.find((p) => p.id === projectId)!
  const memberIds = new Set(db.members.filter((m) => m.projectId === projectId).map((m) => m.userId))
  const tasks = operationalSchedule(db)
    .filter((r) => r.task.projectId === projectId)
    .map(({ task, timing }) => {
      const contractor = db.contractors.find((c) => c.id === task.contractorId)
      const wbs = db.wbs.find((w) => w.id === task.wbsItemId)
      return {
        task,
        start: timing.startDate,
        end: timing.finishDate,
        contractor: contractor?.name ?? '',
        trade: contractor?.trade ?? (wbs?.kind === 'activity' ? wbs.specialty : task.name),
      }
    })
  return {
    projectId,
    name: project.name,
    today: db.today,
    tasks,
    places: places(project, db.wbs),
    people: db.users.filter((u) => memberIds.has(u.id)).map((u) => ({ value: u.id, label: u.fullName })),
    orders: db.workOrders.filter(
      (w) =>
        w.projectId === projectId && (actor.role !== 'siteSupervisor' || w.supervisorId === actor.userId),
    ),
    reports: db.reports
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => byDay(b.date) - byDay(a.date)),
    items: db.items
      .filter((i) => i.projectId === projectId && i.kind === 'material')
      .map(({ id, name, unit }) => ({ id, name, unit })),
    transactions: db.transactions.filter((t) => t.projectId === projectId),
  }
}
export type DailyWorkspace = ReturnType<typeof dailyWorkspace>
export function openDailyReports(actor: Actor) {
  return dailyWorkspace(inspect(), actor)
}

export function newReport(data: DailyWorkspace, actor: Actor, date: JalaliDate): DailyReport {
  return {
    id: '',
    supervisorId: actor.userId,
    projectId: data.projectId,
    projectName: data.name,
    date,
    dayOfWeek: weekday(date),
    engineerIds: actor.role === 'siteSupervisor' ? [actor.userId] : [],
    attendance: [],
    workerActivities: [],
    taskLogs: [],
    visits: [],
    meetings: [],
    warehouseTransactionIds: [],
    issues: { none: true },
    media: [],
    review: { status: 'draft', approvals: [] },
  }
}

function persist(actor: Actor, input: DailyReport, submit: boolean) {
  return transaction((db) => {
    if (
      actor.role !== 'siteSupervisor' ||
      actor.projectId !== input.projectId ||
      actor.userId !== input.supervisorId
    )
      throw new Error('فقط سرپرست مسئول گزارش مجاز به ثبت است.')
    requireSupply(db, actor, input.id ? 'dailyReports.update' : 'dailyReports.create')
    if (submit) requireSupply(db, actor, 'dailyReports.create')
    const data = dailyWorkspace(db, actor)
    const date = anchor(input.date).offset(0)
    const previous = data.reports.find((r) => r.id === input.id)
    if (
      input.id &&
      (!previous ||
        !editable(previous.review) ||
        previous.supervisorId !== actor.userId ||
        previous.date !== date ||
        previous.revision !== input.revision ||
        previous.review.status !== input.review.status)
    )
      throw new Error('گزارش تغییر کرده یا قابل ویرایش نیست.')
    if (!previous && data.reports.some((r) => r.date === date && r.supervisorId === actor.userId))
      throw new Error('گزارش این روز قبلاً ثبت شده است.')
    // Review evidence can only be written by the review service.
    delete input.returns
    const report: DailyReport = {
      ...input,
      ...(previous?.returns && { returns: previous.returns }),
      id: previous?.id ?? uuid(),
      date,
      dayOfWeek: weekday(date),
      projectName: data.name,
      revision: (previous?.revision ?? 0) + 1,
      review: previous?.review ?? { status: 'draft', approvals: [] },
      warehouseTransactionIds: [],
    }
    if (!editable(input.review)) throw new Error('ویرایش گزارش ارسال‌شده مجاز نیست.')
    if (report.engineerIds.some((id) => !data.people.some((p) => p.value === id)))
      throw new Error('مهندس عضو پروژه نیست.')
    for (const log of report.taskLogs) {
      const row = data.tasks.find((r) => r.task.id === log.taskId)
      if (row) {
        log.title = row.task.name
        if (row.task.contractorId) log.contractorId = row.task.contractorId
        if (row.contractor) log.contractorName = row.contractor
      } else {
        const old = previous?.taskLogs.find((l) => l.taskId === log.taskId)
        if (
          !isUnplanned(log) ||
          db.reports.some((r) => r.id !== report.id && r.taskLogs.some((l) => l.taskId === log.taskId)) ||
          (!old && db.transactions.some((t) => t.type === 'OUT' && t.taskId === log.taskId)) ||
          (old && (!samePlace(old.location, log.location) || old.title !== log.title || old.wbsItemId !== log.wbsItemId))
        )
          throw new Error('شناسه یا محل فعالیت مازاد معتبر نیست.')
        if (!old && log.wbsItemId) {
          const activity = extraActivities(data, log.location).find((a) => a.id === log.wbsItemId)
          if (activity) log.title = activity.name
        }
      }
    }
    for (const log of previous?.taskLogs ?? []) {
      if (
        isUnplanned(log) &&
        !report.taskLogs.some((l) => l.taskId === log.taskId) &&
        data.transactions.some((t) => t.type === 'OUT' && t.taskId === log.taskId)
      )
        throw new Error('فعالیت مازاد دارای سند انبار قابل حذف نیست.')
    }
    validateDailyReport(data, report, submit)
    report.warehouseTransactionIds = reportDocuments(data.transactions, report).map((t) => t.id)
    if (submit) {
      const user = db.users.find((u) => u.id === actor.userId)!
      report.review = {
        status: 'submitted',
        approvals: [
          {
            role: 'siteSupervisor',
            userId: actor.userId,
            signedAt: new Date().toISOString(),
            signatureUrl: user.signatureUrl || '/demo/signatures/' + actor.userId,
          },
        ],
      }
    }
    const result = reportSchema.safeParse(report)
    if (!result.success) throw new Error('اطلاعات گزارش یا تصویر پیوست معتبر نیست.')

    if (previous) db.reports[db.reports.indexOf(previous)] = report
    else db.reports.push(report)
    return report
  })
}
export function saveDraft(actor: Actor, report: DailyReport) {
  return persist(actor, cloneData(report), false)
}
export function submitReport(actor: Actor, report: DailyReport) {
  return persist(actor, cloneData(report), true)
}
