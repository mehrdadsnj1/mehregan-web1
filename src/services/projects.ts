import { projectInventory } from './planning'
import { anchor, newProject, prepareLayout, type SetupProject } from '../engines/projectWizard'
import { syncCrews } from '../engines/boq'
import { searchKey } from '../utils/persian'
import type { Actor } from '../types/rbac'
import { inspect, transaction, type Database } from './mockDb'
import { allowed } from './permissions'
import { buildSchedule, replaceSchedule, scheduleContext } from './schedule'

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
  return { context, version: JSON.stringify({ current, context, schedule }) }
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

export async function publishProject(actor: Actor, input: SetupProject, create: boolean, version: string) {
  return transaction((db) => {
    requireGrant(db, actor, create ? 'create' : 'update')
    const project = structuredClone(input)
    const index = db.projects.findIndex((p) => p.id === project.id)
    if (!project.id || (create ? index !== -1 : index < 0 || project.id !== actor.projectId))
      throw new Error('شناسه پروژه با عملیات انتخابی سازگار نیست.')
    const current = baseline(db, project.id)
    if (current.version !== version)
      throw new Error('پروژه یا بانک فعالیت‌ها تغییر کرده است. پیش از ثبت، اطلاعات را دوباره بارگیری کنید.')
    // Only the schedule approval transaction can change an issued baseline.
    const saved = db.projects[index]
    delete project.baseline
    if (saved?.baseline) project.baseline = saved.baseline
    project.scheduleRevision = saved?.scheduleRevision ?? 0
    project.code = project.code.trim()
    project.name = project.name.trim()
    if (db.projects.some((p) => p.id !== project.id && searchKey(p.code ?? p.id) === searchKey(project.code)))
      throw new Error('کد پروژه تکراری است.')
    const date = anchor(project.startDate)
    project.startISO = date.iso
    project.startDate = date.offset(0)
    syncCrews(project, db.wbs)
    const plan = buildSchedule(project, current.context)
    if (create) {
      db.projects.push(project)
      db.items.push(...projectInventory(project.id))
      db.members.push({ projectId: project.id, userId: actor.userId, roleIds: [actor.role] })
    } else db.projects[index] = project
    replaceSchedule(db, project.id, plan)
    return project.id
  })
}
