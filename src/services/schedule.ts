import { uuid } from '../utils/crypto'
import { cloneData } from '../utils/browser'
import { expandProject } from '../engines/scheduler'
import { anchor, locationTypes, validateExecution, validateIdentity, type SetupProject } from '../engines/projectWizard'
import { validateBoq } from '../engines/boq'
import { assertProtectedMatrix, conflict } from '../engines/boqExpansion'
import type { Project, ProjectTask, SpaceActivitySelection, TaskDependency, TaskLocation } from '../types/project'
import type { WbsLibrary } from '../types/wbs'
import type { Actor } from '../types/rbac'
import { inspect, transaction, type Database } from './mockDb'
import { allowed } from './permissions'
import { datedSchedule, reviseGantt, simulateGantt, type GanttChange, type GanttPlan } from '../engines/gantt'

export interface ScheduleContext extends WbsLibrary {
  tasks: ProjectTask[]
  manualLinks: TaskDependency[]
  protectedIds: string[]
  protectedSpaceIds?: string[]
  protectedSelections?: SpaceActivitySelection[]
}

function operationalReferences(db: Database, tasks: ProjectTask[]) {
  return [
    ...tasks.filter((t) => t.progressPercent || t.spaceReady || t.availableFrom).map((t) => t.id),
    ...db.projects.flatMap((p) => p.baseline?.activities.map((t) => t.id) ?? []),
    ...db.reports.flatMap((r) => r.taskLogs.map((t) => t.taskId)),
    ...db.reports.flatMap((r) => r.media.flatMap((m) => m.taskId ? [m.taskId] : [])),
    ...db.workOrders.flatMap((w) => w.taskIds),
    ...db.rates.map((r) => r.taskId),
    ...db.statements.map((s) => s.taskId),
    ...db.varianceDecisions.map((v) => v.taskId),
    ...db.statementDeductions.map((d) => d.taskId),
    ...db.purchases.flatMap((p) => (p.taskId ? [p.taskId] : [])),
    ...db.transactions.flatMap((t) => (t.type === 'OUT' ? [t.taskId] : [])),
  ]
}

// Workers, photos and unplanned work may refer to a location with no scheduled activity.
export function protectedReportSpaces(db: Database, saved: Project, next?: Project) {
  const priorType = locationTypes(saved)
  const nextType = next && locationTypes(next)
  const keys = new Set<string>()
  const selections = new Map<string, SpaceActivitySelection>()
  const tasks = db.tasks.filter((t) => t.projectId === saved.id)
  const scheduled = new Set(tasks.map((t) => t.id))
  function protect(location: TaskLocation, wbsActivityId?: string) {
    const type = priorType(location)
    const space = type?.spaces.find((s) => s.id === location.spaceId)
    if (!type || !space) return
    if (nextType && nextType(location)?.id !== type.id)
      throw conflict('PROTECTED_SPACE', 'حذف این طبقه یا واحد مجاز نیست. سوابق گزارش روزانه یا فعالیت دستی به آن وابسته است.')
    keys.add(JSON.stringify([type.id, location.spaceId]))
    if (wbsActivityId && space.wbsItemIds.includes(wbsActivityId)) {
      const selection = { floorTypeId: type.id, spaceId: location.spaceId, wbsActivityId }
      selections.set(JSON.stringify(selection), selection)
    }
  }
  for (const task of tasks) if (task.source === 'manual') protect(task.location)
  // Older drafts could drop a live task while the issued baseline still referred to its space.
  for (const task of saved.baseline?.activities ?? [])
    if (!scheduled.has(task.id)) protect(task.location, task.wbsItemId)
  for (const report of db.reports) {
    if (report.projectId !== saved.id) continue
    for (const row of report.workerActivities) protect(row.location)
    for (const row of report.taskLogs) if (!scheduled.has(row.taskId)) protect(row.location, row.wbsItemId)
    for (const row of report.media) if (!row.taskId || !scheduled.has(row.taskId)) protect(row.location)
  }
  return { protectedSpaceIds: [...keys], protectedSelections: [...selections.values()] }
}

export function scheduleContext(db: Database, projectId: string): ScheduleContext {
  const project = db.projects.find((p) => p.id === projectId)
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
    ...(project ? protectedReportSpaces(db, project) : { protectedSpaceIds: [], protectedSelections: [] }),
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
  assertProtectedMatrix(project, context)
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
    throw conflict(
      'PROTECTED_ACTIVITY',
      'حذف «' +
        previousTasks.get(missing)?.name +
        '» مجاز نیست. فعالیت به سوابق پروژه یا روابط دستی متصل است.',
    )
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
      change.kind === 'create' ? { ...change, id: uuid() } : change,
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
      id: uuid(),
      projectId: project.id,
      version: (project.baseline?.version ?? 0) + 1,
      revision: project.scheduleRevision ?? 0,
      durationDays: plan.durationDays,
      issuedAt,
      tasks: plan.schedule,
      activities: cloneData(network.tasks),
      dependencies: cloneData(network.dependencies),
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
