import { expandProject } from '../engines/scheduler'
import { anchor, validateExecution, validateIdentity, type SetupProject } from '../engines/projectWizard'
import { validateBoq } from '../engines/boq'
import type { Project, ProjectTask, TaskDependency } from '../types/project'
import type { WbsLibrary } from '../types/wbs'
import type { Actor } from '../types/rbac'
import { inspect, transaction, type Database } from './mockDb'
import { allowed } from './permissions'
import { datedSchedule, reviseGantt, simulateGantt, type GanttChange, type GanttPlan } from '../engines/gantt'

export interface ScheduleContext extends WbsLibrary {
  tasks: ProjectTask[]
  manualLinks: TaskDependency[]
  protectedIds: string[]
}

function operationalReferences(db: Database, tasks: ProjectTask[]) {
  return [
    ...tasks.filter((t) => t.progressPercent || t.spaceReady || t.availableFrom).map((t) => t.id),
    ...db.reports.flatMap((r) => r.taskLogs.map((t) => t.taskId)),
    ...db.workOrders.flatMap((w) => w.taskIds),
    ...db.rates.map((r) => r.taskId),
    ...db.statements.map((s) => s.taskId),
    ...db.purchases.flatMap((p) => (p.taskId ? [p.taskId] : [])),
    ...db.transactions.flatMap((t) => (t.type === 'OUT' ? [t.taskId] : [])),
  ]
}

export function scheduleContext(db: Database, projectId: string): ScheduleContext {
  const tasks = db.tasks.filter((t) => t.projectId === projectId)
  const ids = new Set(tasks.map((t) => t.id))
  const manualLinks = db.dependencies.filter(
    (d) => d.source === 'manual' && (ids.has(d.predecessorTaskId) || ids.has(d.successorTaskId)),
  )
  const references = operationalReferences(db, tasks)
  return {
    wbs: db.wbs,
    links: db.links,
    tasks,
    manualLinks,
    protectedIds: [
      ...new Set(
        [...references, ...manualLinks.flatMap((d) => [d.predecessorTaskId, d.successorTaskId])].filter(
          (id) => ids.has(id),
        ),
      ),
    ],
  }
}

export function buildSchedule(project: SetupProject, context: ScheduleContext) {
  validateIdentity(project)
  validateBoq(project, context.wbs)
  validateExecution(project)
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
  const plan = datedSchedule(project, network)
  const { schedule } = plan
  const date = anchor(project.startDate)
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
  return { ...plan, milestones }
}

export function replaceSchedule(db: Database, id: string, plan: GanttPlan) {
  const project = db.projects.find((p) => p.id === id)!
  project.scheduleRevision = (project.scheduleRevision ?? 0) + 1
  const old = new Set(db.tasks.filter((t) => t.projectId === id).map((t) => t.id))
  db.tasks = [...db.tasks.filter((t) => t.projectId !== id), ...plan.tasks]
  db.dependencies = [
    ...db.dependencies.filter((d) => !old.has(d.predecessorTaskId) && !old.has(d.successorTaskId)),
    ...plan.dependencies,
  ]
  db.schedule = [...db.schedule.filter((t) => !old.has(t.taskId)), ...plan.schedule]
}

function scheduleAccess(db: Database, actor: Actor, action: string, version?: string) {
  const role = db.roles.find((r) => r.id === actor.role)
  const project = db.projects.find((p) => p.id === actor.projectId)
  if (
    !project ||
    !db.users.some((u) => u.id === actor.userId && u.roleIds.includes(actor.role)) ||
    !db.members.some(
      (m) => m.projectId === actor.projectId && m.userId === actor.userId && m.roleIds.includes(actor.role),
    ) ||
    !allowed(role, db.disabledModules, 'gantt.read') ||
    !allowed(role, db.disabledModules, 'gantt.' + action)
  )
    throw new Error('مجوز این عملیات در برنامه زمان‌بندی را ندارید.')
  const current = JSON.stringify([project.id, project.scheduleRevision ?? 0, project.baseline?.id])
  if (version !== undefined && current !== version)
    throw new Error('برنامه تغییر کرده است. آخرین نسخه را بررسی کنید.')
  const tasks = db.tasks.filter((t) => t.projectId === project.id)
  const ids = new Set(tasks.map((t) => t.id))
  const dependencies = db.dependencies.filter(
    (d) => ids.has(d.predecessorTaskId) || ids.has(d.successorTaskId),
  )
  return { project, version: current, network: { tasks, dependencies } }
}

export function openGantt(actor: Actor) {
  const db = inspect()
  const { project, version, network } = scheduleAccess(db, actor, 'read')
  return { project, version, plan: datedSchedule(project, network), wbs: db.wbs, today: db.today }
}

export function previewOptimization(actor: Actor, version: string, target: number) {
  const { project, network } = scheduleAccess(inspect(), actor, 'update', version)
  return simulateGantt(project, network, target)
}

export function saveGantt(actor: Actor, version: string, change: GanttChange) {
  return transaction((db) => {
    const action = change.kind === 'optimize' ? 'update' : change.kind
    const { project, network } = scheduleAccess(db, actor, action, version)
    if (change.kind === 'delete' && operationalReferences(db, network.tasks).includes(change.id))
      throw new Error('فعالیت دارای سابقه اجرایی است و قابل حذف نیست.')
    const plan = reviseGantt(
      project,
      network,
      change.kind === 'create' ? { ...change, id: crypto.randomUUID() } : change,
    )
    if (plan.tasks !== network.tasks) replaceSchedule(db, project.id, plan)
    return plan
  })
}

export function publishSchedule(actor: Actor, version: string) {
  return transaction((db) => {
    const { project, network } = scheduleAccess(db, actor, 'approve', version)
    const plan = datedSchedule(project, network)
    if (!plan.tasks.length) throw new Error('برنامه خالی قابل ابلاغ نیست.')
    const issuedAt = new Date().toISOString()
    const signatureUrl = db.users.find((u) => u.id === actor.userId)?.signatureUrl
    project.baseline = {
      id: crypto.randomUUID(),
      projectId: project.id,
      version: (project.baseline?.version ?? 0) + 1,
      revision: project.scheduleRevision ?? 0,
      durationDays: plan.durationDays,
      issuedAt,
      tasks: plan.schedule,
      activities: structuredClone(network.tasks),
      dependencies: structuredClone(network.dependencies),
      approval: {
        role: actor.role,
        userId: actor.userId,
        signedAt: issuedAt,
        ...(signatureUrl && { signatureUrl }),
      },
    }
    return project.baseline
  })
}

// Existing projects without an issued baseline continue to use their wizard schedule.
export function operationalSchedule(db: Pick<Database, 'projects' | 'tasks' | 'schedule'> = inspect()) {
  const live = new Map(db.tasks.map((t) => [t.id, t]))
  return db.projects.flatMap((p: Project) => {
    const activities = p.baseline?.activities ?? db.tasks.filter((t) => t.projectId === p.id)
    const dates = new Map((p.baseline?.tasks ?? db.schedule).map((t) => [t.taskId, t]))
    return activities.flatMap((task) => {
      const timing = dates.get(task.id)
      return timing
        ? [
            {
              task: liveProgress(task, live.get(task.id)),
              timing,
            },
          ]
        : []
    })
  })
}

function liveProgress(task: ProjectTask, current?: ProjectTask) {
  if (!current) return task
  const { progressPercent, status, approvedQuantity, appliedReportIds } = current
  return {
    ...task,
    progressPercent,
    ...(status && { status }),
    ...(approvedQuantity !== undefined && { approvedQuantity }),
    ...(appliedReportIds && { appliedReportIds }),
  }
}
