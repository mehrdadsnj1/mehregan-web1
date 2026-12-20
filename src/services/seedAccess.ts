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
import { hashPasswordSync } from '../utils/password'

export const DEMO_PASSWORD = 'Mehregan@1405'
export const DEMO_USERNAMES: Record<RoleKey, string> = {
  systemAdmin: 'admin',
  projectManager: 'pm',
  projectControlManager: 'control',
  executiveManager: 'exec',
  siteSupervisor: 'supervisor',
  warehouseKeeper: 'warehouse',
  procurement: 'procurement',
  technicalOffice: 'technical',
}

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase()
}

export function migrateUsers(users: User[]) {
  const taken = new Set(
    users
      .map((u) => (u.username ? normalizeUsername(u.username) : ''))
      .filter(Boolean),
  )
  for (const user of users) {
    if (!user.username?.trim()) {
      const base =
        user.id in DEMO_USERNAMES
          ? DEMO_USERNAMES[user.id as RoleKey]
          : normalizeUsername(user.id).replace(/[^a-z0-9._-]/g, '') || 'user'
      let candidate = base
      let suffix = 2
      while (taken.has(candidate)) {
        candidate = `${base}${suffix++}`
      }
      user.username = candidate
      taken.add(candidate)
    } else {
      user.username = normalizeUsername(user.username)
    }
    if (!user.passwordSalt || !user.passwordHash) {
      const salt = `mehregan-seed-${user.id}`
      user.passwordSalt = salt
      user.passwordHash = hashPasswordSync(DEMO_PASSWORD, salt)
    }
    if (typeof user.isActive !== 'boolean') user.isActive = true
    if (typeof user.mustChangePassword !== 'boolean') user.mustChangePassword = false
  }
}
type Grant = `${Permission['domain']}.${Permission['action']}`
export function projectGrants(id: string): Grant[] {
  return ['systemAdmin', 'projectManager', 'projectControlManager'].includes(id)
    ? ['projects.read', 'projects.create', 'projects.update']
    : []
}
export const ganttEdits: Grant[] = ['gantt.create', 'gantt.update', 'gantt.delete']
const grants: Record<RoleKey, Grant[]> = {
  systemAdmin: ['settings.read', 'rbac.update', 'users.update', 'backup.restore', 'statements.read'],
  projectManager: [
    'dashboard.read',
    'reviews.read',
    'reviews.approve',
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
    'statements.read',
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
export function migrateReviewGrants(roles: Role[]) {
  const role = roles.find((r) => r.id === 'projectManager')
  const old = defaultPermissions('projectManager').filter((id) => id !== 'reviews.approve')
  if (role && role.permissionIds.length === old.length && old.every((id) => role.permissionIds.includes(id)))
    role.permissionIds.push('reviews.approve')
}
export function migrateDailyGrants(roles: Role[]) {
  const role = roles.find((r) => r.id === 'siteSupervisor')
  const old = defaultPermissions('siteSupervisor').filter((id) => id !== 'dailyReports.update')
  if (role && role.permissionIds.length === old.length && old.every((id) => role.permissionIds.includes(id)))
    role.permissionIds.push('dailyReports.update')
}
export function migrateGanttGrants(roles: Role[]) {
  const role = roles.find((r) => r.id === 'projectControlManager')
  const currentWithoutGantt = defaultPermissions('projectControlManager').filter(
    (id) => !ganttEdits.some((edit) => id === edit),
  )
  const preV7WithoutGantt = currentWithoutGantt.filter((id) => id !== 'statements.read')
  const matches = (target: string[]) =>
    role && role.permissionIds.length === target.length && target.every((id) => role.permissionIds.includes(id))
  if (matches(currentWithoutGantt) || matches(preV7WithoutGantt)) role!.permissionIds.push(...ganttEdits)
}
export function migrateStatementGrants(roles: Role[]) {
  for (const roleId of ['projectControlManager', 'systemAdmin'] as const) {
    const role = roles.find((r) => r.id === roleId)
    const expected = normalizeRole({
      id: roleId,
      name: roleLabels[roleId],
      landing: home[roleId],
      permissionIds: defaultPermissions(roleId),
    }).permissionIds.filter((id) => id !== 'statements.read')
    if (
      role &&
      role.permissionIds.length === expected.length &&
      expected.every((id) => role.permissionIds.includes(id))
    )
      role.permissionIds.push('statements.read')
  }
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
    username: DEMO_USERNAMES[role],
    roleIds: [role],
    phone: '0912000000' + i,
    email: role.toLowerCase() + '@example.com',
    isActive: true,
    mustChangePassword: false,
  }))
  migrateUsers(users)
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
