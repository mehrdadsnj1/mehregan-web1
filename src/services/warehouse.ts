import {
  auditMaterialVariance,
  lowStockAlerts,
  prerequisiteAlerts,
  validateCheckout,
} from '../engines/warehouseRules'
import type { DailyTaskLog } from '../types/dailyReport'
import type { JalaliDate } from '../types/project'
import { resourceForVolume } from '../engines/scheduler'
import { read } from './mockDb'

export async function warehouseAlerts() {
  const [items, tasks, wbs, schedule, today] = await Promise.all([
    read('items'),
    read('tasks'),
    read('wbs'),
    read('schedule'),
    read('today'),
  ])
  const planned = tasks.flatMap((task) => {
    const activity = wbs.find((w) => w.id === task.wbsItemId)
    const timing = schedule.find((t) => t.taskId === task.id)
    if (!timing || activity?.kind !== 'activity' || task.progressPercent === 100) return []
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
      const task = tasks.find((t) => t.id === rule.taskId)!
      const resource =
        rule.kind === 'labor'
          ? rule.trade
          : (items.find((i) => i.projectId === rule.projectId && i.id === rule.itemId)?.name ?? rule.itemId)
      return { ...rule, resource, activity: task.name, unitId: task.location.unitId }
    })
    .sort((a, b) => a.daysUntilStart - b.daysUntilStart)
  const shortages = alerts.filter(
    (rule) =>
      rule.kind === 'material' &&
      items.some(
        (i) => i.projectId === rule.projectId && i.id === rule.itemId && i.onHand < rule.quantity.value,
      ),
  )
  return {
    shortages,
    stock: lowStockAlerts(items),
    projectManager: alerts.filter((rule) => rule.notify === 'projectManager'),
    warehouseKeeper: alerts.filter((rule) => rule.notify === 'warehouseKeeper'),
  }
}
async function ledger(taskId: string) {
  const [tasks, transactions, reports] = await Promise.all([
    read('tasks'),
    read('transactions'),
    read('reports'),
  ])
  const task = tasks.find((t) => t.id === taskId)
  if (!task) throw new Error('فعالیت یافت نشد')
  return { task, transactions, reports: reports.filter((r) => r.review.status !== 'draft') }
}
export async function checkConsumption(
  log: Pick<DailyTaskLog, 'taskId' | 'location' | 'id' | 'materialsConsumed'>,
  date: JalaliDate,
) {
  return validateCheckout(await ledger(log.taskId), log, date)
}
export async function reviewVariance(taskId: string, options: Parameters<typeof auditMaterialVariance>[1]) {
  return auditMaterialVariance(await ledger(taskId), options)
}
