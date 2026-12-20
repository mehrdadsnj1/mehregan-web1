import { editable, isUnplanned, extraTask } from '../engines/dailyReportRules'
import type { Actor } from '../types/rbac'
import type { Database } from './mockDb'
import { allowed } from './permissions'
import { operationalSchedule } from './schedule'
import { floorLabel, projectFloors } from '../engines/ganttLayout'
import { fa } from '../utils/persian'

export function canSupply(db: Database, actor: Actor, permission: string) {
  const role = db.roles.find((r) => r.id === actor.role)
  return (
    db.projects.some((p) => p.id === actor.projectId) &&
    db.users.some((u) => u.id === actor.userId && u.roleIds.includes(actor.role)) &&
    db.members.some(
      (m) => m.userId === actor.userId && m.projectId === actor.projectId && m.roleIds.includes(actor.role),
    ) &&
    allowed(role, db.disabledModules, permission.split('.')[0] + '.read') &&
    allowed(role, db.disabledModules, permission)
  )
}
export function requireSupply(db: Database, actor: Actor, permission: string) {
  if (!canSupply(db, actor, permission)) throw new Error('مجوز این عملیات در پروژه فعال را ندارید.')
}
export function getItem(db: Database, actor: Actor, id: string) {
  const item = db.items.find((i) => i.projectId === actor.projectId && i.id === id)
  if (!item) throw new Error('کالا در این پروژه یافت نشد.')
  return item
}
export function getRequest(db: Database, actor: Actor, id: string) {
  const request = db.purchases.find((p) => p.projectId === actor.projectId && p.id === id)
  if (!request) throw new Error('درخواست خرید در این پروژه یافت نشد.')
  return request
}
export function getTask(db: Database, actor: Actor, taskId: string) {
  const row = operationalSchedule(db).find(
    ({ task }) => task.projectId === actor.projectId && task.id === taskId,
  )
  if (!row) throw new Error('فعالیت در برنامه اجرایی پروژه یافت نشد.')
  return row.task
}
export function extraAllocations(db: Database) {
  return db.reports.flatMap((r) =>
    r.taskLogs.filter(isUnplanned).map((log) => ({
      task: { ...extraTask(r.projectId, log), name: 'مازاد · ' + log.title },
      timing: { startDate: r.date },
      open: editable(r.review),
    })),
  )
}
export function supplyChoices(db: Database, actor: Actor, extras: ReturnType<typeof extraAllocations> = []) {
  const project = db.projects.find((p) => p.id === actor.projectId)!
  const floors = projectFloors(project)
  const tasks = [...operationalSchedule(db), ...extras]
    .filter((r) => r.task.projectId === project.id)
    .map(({ task, timing }) => {
      const { floorId, unitId, spaceId } = task.location
      const floor = floors.find((f) => f.id === floorId)
      const unit = floor?.units.find((u) => u.id === unitId)
      const space = project.unitTypes
        .find((t) => t.id === unit?.unitTypeId)
        ?.spaces.find((s) => s.id === spaceId)
      const location = fa([floor ? floorLabel(floor) : floorId, unit?.label || unitId].join(' · '))
      const activity = fa([task.name, space && space.name + ' ' + space.number].filter(Boolean).join(' · '))
      return {
        value: task.id,
        label: location + ' · ' + activity,
        activity,
        location,
        floorId,
        unitId,
        start: timing.startDate,
      }
    })
  const items = db.items
    .filter((i) => i.projectId === project.id)
    .map((i) => ({ value: i.id, label: fa(i.name) + ' (' + i.unit + ')', name: i.name, unit: i.unit }))
  return { project: project.name, today: db.today, tasks, items }
}
export type SupplyChoices = ReturnType<typeof supplyChoices>
