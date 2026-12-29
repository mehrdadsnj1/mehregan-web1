import { sha256 } from '../utils/sha256'
import { cloneData } from '../utils/browser'
import { projectInventory } from './planning'
import { anchor, newProject, prepareLayout, type SetupProject } from '../engines/projectWizard'
import { syncCrews, validateBoq } from '../engines/boq'
import { assertProtectedMatrix, conflict, normalizeMatrix } from '../engines/boqExpansion'
import { searchKey } from '../utils/persian'
import type { Project } from '../types/project'
import type { Actor } from '../types/rbac'
import { inspect, transaction, type Database } from './mockDb'
import { allowed } from './permissions'
import { buildSchedule, protectedReportSpaces, replaceSchedule, scheduleContext } from './schedule'

function requireGrant(db: Database, actor: Actor, action: 'read' | 'create' | 'update') {
  const role = db.roles.find((r) => r.id === actor.role)
  if (
    !db.users.some((u) => u.id === actor.userId && u.roleIds.includes(actor.role)) ||
    !db.members.some(
      (m) => m.projectId === actor.projectId && m.userId === actor.userId && m.roleIds.includes(actor.role),
    ) ||
    !allowed(role, db.disabledModules, 'projects.read') ||
    !allowed(role, db.disabledModules, 'projects.' + action)
  )
    throw new Error('مجوز دسترسی به این پروژه را ندارید.')
}

function baseline(db: Database, id: string) {
  const current = db.projects.find((p) => p.id === id)
  const context = scheduleContext(db, id)
  const ids = new Set(context.tasks.map((t) => t.id))
  const schedule = db.schedule.filter((t) => ids.has(t.taskId))
  return { context, version: JSON.stringify({ id, current, context, schedule }) }
}

function checkSetup(db: Database, actor: Actor, project: Project, create: boolean, version: string) {
  requireGrant(db, actor, create ? 'create' : 'update')
  const index = db.projects.findIndex((p) => p.id === project.id)
  if (!project.id || (create ? index !== -1 : index < 0 || project.id !== actor.projectId))
    throw new Error('شناسه پروژه با عملیات انتخابی سازگار نیست.')
  const current = baseline(db, project.id)
  if (current.version !== version)
    throw conflict('STALE_SETUP', 'پروژه یا بانک فعالیت‌ها تغییر کرده است. اطلاعات را دوباره بارگیری کنید.')
  const saved = db.projects[index]
  if (saved) protectedReportSpaces(db, saved, project)
  return { index, saved, context: current.context }
}

export function validateBoqPreview(actor: Actor, project: Project, version: string) {
  const { context } = checkSetup(inspect(), actor, project, project.id !== actor.projectId, version)
  assertProtectedMatrix(project, context)
  validateBoq(project, context.wbs, false)
}

export function openSetup(actor: Actor, create = false) {
  const db = inspect()
  requireGrant(db, actor, create ? 'create' : 'read')
  const active = db.projects.find((p) => p.id === actor.projectId)
  if (!active) throw new Error('پروژه فعال یافت نشد.')
  const project = create ? newProject(db.wbs) : active
  if (!project.execution || project.code === undefined) throw new Error('مشخصات پروژه ناقص است.')
  const initial = baseline(db, project.id)
  prepareLayout(project)
  const draft: SetupProject = { ...project, execution: project.execution, code: project.code }
  syncCrews(draft, db.wbs)
  const savedUnits = new Map(project.floorGroups.flatMap((g) => g.floors).map((f) => [f.id, [...f.units]]))
  return { ...initial, draft, create, savedUnits }
}

export async function publishProject(
  actor: Actor,
  input: SetupProject,
  create: boolean,
  version: string,
  idempotencyKey?: string,
) {
  // Mock replays are scoped like the HTTP command and never enter a domain backup.
  const scope = JSON.stringify([actor.userId, actor.role, actor.projectId, create, idempotencyKey])
  const fingerprint = idempotencyKey ? sha256(JSON.stringify([input, version])) : ''
  if (idempotencyKey) {
    const db = inspect()
    requireGrant(db, actor, create ? 'create' : 'update')
    const replay = db.setupReplays?.find((r) => r.scope === scope)
    if (replay) {
      if (replay.fingerprint !== fingerprint)
        throw conflict('IDEMPOTENCY_CONFLICT', 'کلید ثبت قبلاً برای درخواست دیگری استفاده شده است.')
      return replay.projectId
    }
  }
  return transaction((db) => {
    const { index, saved, context } = checkSetup(db, actor, input, create, version)
    const project = cloneData(input)
    // Only the schedule approval transaction can change an issued baseline.
    delete project.baseline
    if (saved?.baseline) project.baseline = saved.baseline
    project.scheduleRevision = saved?.scheduleRevision ?? 0
    // Derive the new matrix revision from persisted selections, never the submitted revision.
    if (saved?.selectionHash) project.selectionHash = saved.selectionHash
    else delete project.selectionHash
    project.matrixRevision = saved?.matrixRevision ?? 1
    normalizeMatrix(project)
    project.code = project.code.trim()
    project.name = project.name.trim()
    if (db.projects.some((p) => p.id !== project.id && searchKey(p.code ?? p.id) === searchKey(project.code)))
      throw new Error('کد پروژه تکراری است.')
    const date = anchor(project.startDate)
    project.startISO = date.iso
    project.startDate = date.offset(0)
    syncCrews(project, db.wbs)
    const plan = buildSchedule(project, context)
    if (create) {
      db.projects.push(project)
      db.items.push(...projectInventory(project.id))
      db.members.push({ projectId: project.id, userId: actor.userId, roleIds: [actor.role] })
    } else db.projects[index] = project
    replaceSchedule(db, project.id, plan)
    if (idempotencyKey)
      db.setupReplays = [{ scope, fingerprint, projectId: project.id }, ...(db.setupReplays ?? [])].slice(
        0,
        64,
      )
    return project.id
  })
}

export function deleteProject(actor: Actor, projectId: string) {
  return transaction((db) => {
    if (actor.role !== 'systemAdmin') throw new Error('حذف پروژه فقط برای مدیر سامانه مجاز است.')
    const isMember = db.members.some(
      (m) => m.projectId === projectId && m.userId === actor.userId && m.roleIds.includes('systemAdmin'),
    )
    if (!isMember) throw new Error('حذف پروژه فقط برای مدیر سامانه عضو پروژه مجاز است.')
    if (db.projects.length <= 1) throw new Error('امکان حذف آخرین پروژه سامانه وجود ندارد.')
    const idx = db.projects.findIndex((p) => p.id === projectId)
    if (idx === -1) throw new Error('پروژه یافت نشد.')
    db.projects.splice(idx, 1)
    db.members = db.members.filter((m) => m.projectId !== projectId)
    db.presence = db.presence.filter((p) => p.projectId !== projectId)
    db.items = db.items.filter((i) => i.projectId !== projectId)
    const taskIds = new Set(db.tasks.filter((t) => t.projectId === projectId).map((t) => t.id))
    db.tasks = db.tasks.filter((t) => t.projectId !== projectId)
    db.schedule = db.schedule.filter((s) => !taskIds.has(s.taskId))
    db.dependencies = db.dependencies.filter(
      (d) => !taskIds.has(d.predecessorTaskId) && !taskIds.has(d.successorTaskId),
    )
  })
}
