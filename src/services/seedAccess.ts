import {
  roleLabels,
  home,
  type Permission,
  type RoleKey,
  type Role,
  type User,
  type ProjectPresence,
} from '../types/rbac'

import { normalizeRole, permissionCatalog } from './permissions'
type Grant = `${Permission['domain']}.${Permission['action']}`
export function projectGrants(id: string): Grant[] {
  return ['systemAdmin', 'projectManager', 'projectControlManager'].includes(id)
    ? ['projects.read', 'projects.create', 'projects.update']
    : []
}
export const ganttEdits: Grant[] = ['gantt.create', 'gantt.update', 'gantt.delete']
const grants: Record<RoleKey, Grant[]> = {
  systemAdmin: ['settings.read', 'rbac.update', 'users.update', 'backup.restore'],
  projectManager: [
    'dashboard.read',
    'reviews.read',
    'wbs.read',
    'projects.read',
    'gantt.read',
    'dailyReports.read',
    'warehouse.read',
    'procurement.approve',
    'statements.approve',
  ],
  projectControlManager: [
    'reviews.read',
    'wbs.update',
    'projects.update',
    'gantt.approve',
    ...ganttEdits,
    'dailyReports.approve',
    'warehouse.read',
  ],
  executiveManager: ['reviews.read', 'dailyReports.approve', 'gantt.read', 'warehouse.read'],
  siteSupervisor: ['dailyReports.create', 'dailyReports.update', 'gantt.read'],
  warehouseKeeper: ['warehouse.update', 'procurement.create'],
  procurement: ['procurement.update'],
  technicalOffice: ['statements.update', 'projects.read', 'wbs.read'],
}
function defaultPermissions(id: RoleKey) {
  return [...new Set([...grants[id], ...projectGrants(id)].flatMap((p) => [p, p.split('.')[0] + '.read']))]
}
export function migrateDailyGrants(roles: Role[]) {
  const role = roles.find((r) => r.id === 'siteSupervisor')
  const old = defaultPermissions('siteSupervisor').filter((id) => id !== 'dailyReports.update')
  if (role && role.permissionIds.length === old.length && old.every((id) => role.permissionIds.includes(id)))
    role.permissionIds.push('dailyReports.update')
}
export function migrateGanttGrants(roles: Role[]) {
  const role = roles.find((r) => r.id === 'projectControlManager')
  const old = defaultPermissions('projectControlManager').filter(
    (id) => !ganttEdits.some((edit) => id === edit),
  )
  if (role && role.permissionIds.length === old.length && old.every((id) => role.permissionIds.includes(id)))
    role.permissionIds.push(...ganttEdits)
}
export function seedAccess(projectId: string) {
  const keys = Object.keys(roleLabels) as RoleKey[]
  const names = [
    'نرگس شریفی',
    'مهدی فرهمند',
    'سارا امینی',
    'رضا اعتمادی',
    'علی کاویانی',
    'حسن بهرامی',
    'لیلا صادقی',
    'پویا رستگار',
  ]
  const users: User[] = keys.map((role, i) => ({
    id: role,
    fullName: names[i]!,
    roleIds: [role],
    phone: '0912000000' + i,
    email: role.toLowerCase() + '@example.com',
  }))
  const members = users.map(({ id, roleIds }) => ({ userId: id, projectId, roleIds }))
  const presence: ProjectPresence[] = keys.map((userId, i) => ({
    projectId,
    userId,
    online: i < 6,
    status: i >= 6 ? 'offline' : i === 2 ? 'busy' : 'online',
    activity: [
      'تنظیمات سامانه',
      'پایش پیشرفت پروژه',
      'بررسی گانت‌چارت',
      'بازدید کارگاه',
      'گزارش روزانه طبقه ۲',
      'کنترل موجودی انبار',
      'پیگیری خرید',
      'بررسی صورت‌وضعیت',
    ][i]!,
    lastSeenAt: '2026-04-15T10:00:00+03:30',
  }))
  const roles: Role[] = keys.map((id) =>
    normalizeRole({
      id,
      name: roleLabels[id],
      landing: home[id],
      permissionIds: defaultPermissions(id),
    }),
  )
  return {
    users,
    members,
    presence,
    roles,
    permissions: permissionCatalog(),
    disabledModules: [] as string[],
  }
}
