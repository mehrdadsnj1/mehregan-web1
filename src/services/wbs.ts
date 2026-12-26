import { cloneData } from '../utils/browser'
import type { Actor } from '../types/rbac'
import type { MasterWbsItem, WbsLibrary, MasterWbsDependency } from '../types/wbs'
import { syncPredecessors, touches, validateLibrary } from '../engines/wbsRules'
import { transaction, inspect, type Database } from './mockDb'
import { allowed } from './permissions'

function requireGrant(db: Database, actor: Actor, action: 'read' | 'create' | 'update' | 'delete') {
  const role = db.roles.find((r) => r.id === actor.role)
  if (
    !db.users.some((u) => u.id === actor.userId && u.roleIds.includes(actor.role)) ||
    !db.members.some(
      (m) => m.projectId === actor.projectId && m.userId === actor.userId && m.roleIds.includes(actor.role),
    ) ||
    !allowed(role, db.disabledModules, 'wbs.read') ||
    !allowed(role, db.disabledModules, 'wbs.' + action)
  )
    throw new Error('شما مجوز انجام این عملیات را ندارید.')
}

function validateChange(db: Database, actor: Actor, next: WbsLibrary) {
  validateLibrary(
    next,
    db.items.filter((i) => i.projectId === actor.projectId),
  )
  const index = new Map(next.wbs.map((item) => [item.id, item]))
  const used = new Set(db.tasks.map((t) => t.wbsItemId))
  for (const report of db.reports)
    for (const log of report.taskLogs) {
      if (!log.wbsItemId) continue
      used.add(log.wbsItemId)
      const item = index.get(log.wbsItemId)
      if (item?.kind === 'activity' && item.unit !== log.quantity.unit)
        throw new Error('تغییر واحد فعالیت استفاده‌شده در گزارش روزانه مجاز نیست.')
    }
  for (const project of db.projects) {
    for (const task of project.baseline?.activities ?? []) used.add(task.wbsItemId)
    for (const type of project.unitTypes)
      for (const space of type.spaces) for (const id of space.wbsItemIds) used.add(id)
    for (const line of [...project.boq, ...(project.boqOverrides ?? [])]) {
      used.add(line.wbsItemId)
      const item = index.get(line.wbsItemId)
      if (item?.kind === 'activity' && item.unit !== line.quantity.unit)
        throw new Error('تغییر واحد فعالیت استفاده‌شده در متره مجاز نیست.')
    }
  }
  for (const old of db.wbs) {
    const item = index.get(old.id)
    if (item && old.kind !== item.kind) throw new Error('تغییر نوع فصل یا فعالیت مجاز نیست.')
    if (!item && used.has(old.id)) throw new Error('فعالیت در پروژه استفاده شده و قابل حذف نیست.')
  }
  syncPredecessors(next)
}

function write(db: Database, next: WbsLibrary) {
  db.wbs = next.wbs
  db.links = next.links
}

export async function saveWbsItem(actor: Actor, item: MasterWbsItem, relations?: MasterWbsDependency[]) {
  return transaction((db) => {
    const index = db.wbs.findIndex((i) => i.id === item.id)
    requireGrant(db, actor, index < 0 ? 'create' : 'update')
    const next: WbsLibrary = { wbs: [...db.wbs], links: db.links }
    next.wbs[index < 0 ? db.wbs.length : index] = cloneData(item)
    if (relations) {
      if (relations.some((l) => !touches(l, item.id))) throw new Error('رابطه به این فعالیت مربوط نیست.')
      next.links = [...db.links.filter((l) => !touches(l, item.id)), ...cloneData(relations)]
    }
    validateChange(db, actor, next)
    write(db, next)
    return item.id
  })
}

export async function deleteWbsItem(actor: Actor, id: string) {
  transaction((db) => {
    requireGrant(db, actor, 'delete')
    if (!db.wbs.some((i) => i.id === id)) throw new Error('فصل یا فعالیت پیدا نشد.')
    if (db.wbs.some((i) => i.parentId === id)) throw new Error('ابتدا فعالیت‌های این فصل را حذف کنید.')
    const next = { wbs: db.wbs.filter((i) => i.id !== id), links: db.links.filter((l) => !touches(l, id)) }
    validateChange(db, actor, next)
    write(db, next)
  })
}

// Object property order differs between an Excel row and a stored object.
function signature(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((key) => [key, v[key]]),
        )
      : v,
  )
}

function checkImport(db: Database, actor: Actor, next: WbsLibrary) {
  requireGrant(db, actor, 'read')
  validateChange(db, actor, next)
  const before = new Map(db.wbs.map((i) => [i.id, i]))
  const after = new Set(next.wbs.map((i) => i.id))
  const created = next.wbs.filter((i) => !before.has(i.id)).length
  const deleted = db.wbs.filter((i) => !after.has(i.id)).length
  const updated = next.wbs.filter(
    (i) => before.has(i.id) && signature(before.get(i.id)) !== signature(i),
  ).length
  const retained = (l: MasterWbsDependency) =>
    [l.predecessorId, l.successorId].every((id) => before.has(id) && after.has(id))
  const relations = (links: MasterWbsDependency[]) => links.filter(retained).map(signature).sort().join('\n')
  const changedLinks = relations(db.links) !== relations(next.links)
  if (created) requireGrant(db, actor, 'create')
  if (deleted) requireGrant(db, actor, 'delete')
  if (updated || changedLinks || !created) requireGrant(db, actor, 'update')
  return { created, updated, deleted, changedLinks }
}

export function previewWbsImport(actor: Actor, library: WbsLibrary) {
  return checkImport(inspect(), actor, cloneData(library))
}

export async function importWbs(actor: Actor, library: WbsLibrary, expected: WbsLibrary) {
  return transaction((db) => {
    if (signature({ wbs: db.wbs, links: db.links }) !== signature(expected))
      throw new Error('بانک تغییر کرده است. فایل را دوباره بررسی کنید.')
    const next = cloneData(library)
    const changes = checkImport(db, actor, next)
    write(db, next)
    return changes
  })
}
