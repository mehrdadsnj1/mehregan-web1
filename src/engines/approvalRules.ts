import { checkoutBalances } from './warehouseRules'
import { Decimal } from 'decimal.js'
import { editable, isUnplanned, samePlace, taskLedger, type ReportContext } from './dailyReportRules'
import type { DailyReport, DailyTaskLog } from '../types/dailyReport'
import type { Actor } from '../types/rbac'
import type { ProjectTask } from '../types/project'

export function canReview(actor: Actor, report: DailyReport) {
  const { status, approvals } = report.review
  return (
    report.projectId === actor.projectId &&
    !approvals.some((a) => a.userId === actor.userId) &&
    ((status === 'submitted' && actor.role === 'executiveManager') ||
      (status === 'fieldApproved' && actor.role === 'projectControlManager'))
  )
}

export function requirePersian(value: string) {
  if (!/[آ-غف-ی]/u.test(value.trim().replace(/[^\p{L}]/gu, '')))
    throw new Error('توضیح را به فارسی وارد کنید.')
  return value.trim()
}

// The signed daily quantity stays unchanged. Only the statement uses the cumulative quantity.
export function applyProgress(tasks: ProjectTask[], report: DailyReport, others: DailyReport[]) {
  const completed: DailyTaskLog[] = []
  for (const log of report.taskLogs) {
    const task = tasks.find((t) => t.id === log.taskId && t.projectId === report.projectId)
    if (!task) {
      if (!isUnplanned(log)) throw new Error('فعالیت برنامه یافت نشد.')
      if (log.status === 'completed') completed.push(log)
      continue
    }
    if (
      !samePlace(task.location, log.location) ||
      task.volume.unit !== log.quantity.unit ||
      (task.contractorId && task.contractorId !== log.contractorId)
    )
      throw new Error('مشخصات فعالیت با برنامه جاری مطابقت ندارد.')
    if (task.progressPercent >= 100 || task.appliedReportIds?.includes(report.id))
      throw new Error('کارکرد این فعالیت قبلاً اعمال شده است.')

    let signed = new Decimal(0)
    let pending = false
    for (const other of others) {
      if (other.projectId !== report.projectId || editable(other.review)) continue
      const prior = other.taskLogs.find((l) => l.taskId === task.id && samePlace(l.location, task.location))
      if (!prior) continue
      if (other.review.status !== 'approved') pending = true
      else {
        if (
          prior.status === 'completed' ||
          prior.contractorId !== log.contractorId ||
          prior.quantity.unit !== log.quantity.unit
        )
          throw new Error('سابقه تأییدشده با این کارکرد سازگار نیست.')
        signed = signed.plus(prior.quantity.value)
      }
    }
    const official =
      task.approvedQuantity ?? new Decimal(task.volume.value).mul(task.progressPercent).div(100)
    const quantity = Decimal.max(official, signed).plus(log.quantity.value)
    if (quantity.gt(task.volume.value)) throw new Error('مجموع کار از مقدار متره بیشتر است.')
    const done = log.status === 'completed' || quantity.eq(task.volume.value)
    if (done && pending) throw new Error('ابتدا گزارش‌های دیگر این فعالیت را تعیین تکلیف کنید.')
    task.status = done ? 'completed' : 'in_progress'
    task.approvedQuantity = quantity.toNumber()
    task.progressPercent = done ? 100 : quantity.mul(100).div(task.volume.value).toNumber()
    ;(task.appliedReportIds ??= []).push(report.id)
    if (done)
      completed.push({
        ...log,
        status: 'completed',
        quantity: { ...log.quantity, value: task.approvedQuantity },
      })
  }
  return completed.filter((l) => l.contractorId !== 'site')
}

export function consumptionPreview(data: ReportContext, report: DailyReport) {
  const context = { ...data, reports: data.reports.filter((r) => r.id !== report.id) }
  return report.taskLogs.flatMap((log) => {
    const ledger = taskLedger(context, log)
    // Show the selected revision once, even when it has been returned for corrections.
    const reports = [...ledger.reports, report]
    return checkoutBalances({ ...ledger, reports }, report.date).map((row) => ({
      ...row,
      activity: log.title ?? data.tasks.find((t) => t.task.id === log.taskId)?.task.name ?? log.description,
      material: data.items.find((i) => i.id === row.itemId)?.name ?? row.itemId,
      daily: log.materialsConsumed.find((m) => m.itemId === row.itemId)?.quantity.value ?? 0,
    }))
  })
}
