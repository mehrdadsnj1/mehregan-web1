import { calculateCPM, expandProject } from '../engines/scheduler'
import { anchor, validateExecution, validateIdentity, type SetupProject } from '../engines/projectWizard'
import { validateBoq } from '../engines/boq'
import type { ProjectTask, TaskDependency } from '../types/project'
import type { WbsLibrary } from '../types/wbs'
import type { Database } from './mockDb'

export interface ScheduleContext extends WbsLibrary {
  tasks: ProjectTask[]
  manualLinks: TaskDependency[]
  protectedIds: string[]
}

export function scheduleContext(db: Database, projectId: string): ScheduleContext {
  const tasks = db.tasks.filter((t) => t.projectId === projectId)
  const ids = new Set(tasks.map((t) => t.id))
  const manualLinks = db.dependencies.filter(
    (d) => d.source === 'manual' && (ids.has(d.predecessorTaskId) || ids.has(d.successorTaskId)),
  )
  const references = [
    ...tasks.filter((t) => t.progressPercent || t.spaceReady || t.availableFrom).map((t) => t.id),
    ...db.reports.flatMap((r) => r.taskLogs.map((t) => t.taskId)),
    ...db.workOrders.flatMap((w) => w.taskIds),
    ...db.rates.map((r) => r.taskId),
    ...db.statements.map((s) => s.taskId),
    ...db.transactions.flatMap((t) => (t.type === 'OUT' ? [t.taskId] : [])),
    ...manualLinks.flatMap((d) => [d.predecessorTaskId, d.successorTaskId]),
  ]
  return {
    wbs: db.wbs,
    links: db.links,
    tasks,
    manualLinks,
    protectedIds: [...new Set(references.filter((id) => ids.has(id)))],
  }
}

export function buildSchedule(project: SetupProject, context: ScheduleContext) {
  validateIdentity(project)
  validateBoq(project, context.wbs)
  validateExecution(project)
  const date = anchor(project.startDate)
  const previousTasks = new Map(context.tasks.map((t) => [t.id, t]))
  const network = expandProject(project, context.wbs, context.links, {
    previousTasks,
    crewContinuity: project.execution.crewContinuity,
    manualTasks: context.tasks.filter((t) => t.source === 'manual'),
    manualLinks: context.manualLinks,
  })
  const ids = new Set(network.tasks.map((t) => t.id))
  const missing = context.protectedIds.find((id) => !ids.has(id))
  if (missing)
    throw new Error(
      'حذف «' +
        previousTasks.get(missing)?.name +
        '» مجاز نیست. فعالیت به سوابق پروژه یا روابط دستی متصل است.',
    )
  for (const task of network.tasks) {
    if (
      task.source === 'manual' &&
      !project.floorGroups.some((group) =>
        group.floors.some(
          (f) =>
            f.id === task.location.floorId &&
            f.units.some(
              (u) =>
                u.id === task.location.unitId &&
                project.unitTypes
                  .find((type) => type.id === u.unitTypeId)
                  ?.spaces.some((s) => s.id === task.location.spaceId),
            ),
        ),
      )
    )
      throw new Error('محل فعالیت دستی «' + task.name + '» باید حفظ شود.')
  }
  const cpm = calculateCPM(network)
  const schedule = cpm.tasks.map((t) => ({
    ...t,
    startDate: date.offset(t.es),
    finishDate: date.offset(t.ef - 1),
  }))
  const finishes = new Map<string, number>()
  network.tasks.forEach((task, i) => {
    const id = task.location.floorId
    finishes.set(id, Math.max(finishes.get(id) ?? 0, schedule[i]!.ef))
  })
  const milestones = project.floorGroups
    .flatMap((g) => g.floors)
    .flatMap((f) => {
      const day = finishes.get(f.id)
      return day ? [{ id: f.id, label: f.label ?? String(f.number), day, date: date.offset(day - 1) }] : []
    })
  return {
    ...network,
    schedule,
    durationDays: cpm.durationDays,
    critical: schedule.filter((t) => t.isCritical).length,
    milestones,
    finish: date.offset(cpm.durationDays - 1),
  }
}

export function replaceSchedule(db: Database, id: string, plan: ReturnType<typeof buildSchedule>) {
  const old = new Set(db.tasks.filter((t) => t.projectId === id).map((t) => t.id))
  db.tasks = [...db.tasks.filter((t) => t.projectId !== id), ...plan.tasks]
  db.dependencies = [
    ...db.dependencies.filter((d) => !old.has(d.predecessorTaskId) && !old.has(d.successorTaskId)),
    ...plan.dependencies,
  ]
  db.schedule = [...db.schedule.filter((t) => !old.has(t.taskId)), ...plan.schedule]
}
