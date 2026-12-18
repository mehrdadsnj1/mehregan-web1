import {
  roleLabels,
  type Permission,
  type RoleKey,
  type Role,
  type User,
  type ProjectPresence,
} from '../types/rbac'

type Grant = `${Permission['domain']}.${Permission['action']}`
const grants: Record<RoleKey, Grant[]> = {
  systemAdmin: ['settings.read', 'rbac.update', 'users.update', 'backup.restore'],
  projectManager: [
    'dashboard.read',
    'reviews.read',
    'settings.read',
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
    'dailyReports.approve',
    'warehouse.read',
  ],
  executiveManager: ['reviews.read', 'dailyReports.approve', 'gantt.read', 'warehouse.read'],
  siteSupervisor: ['dailyReports.create', 'gantt.read'],
  warehouseKeeper: ['warehouse.update', 'procurement.create'],
  procurement: ['procurement.update'],
  technicalOffice: ['statements.update', 'projects.read', 'wbs.read'],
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
  const users: User[] = keys.map((role, i) => ({ id: role, fullName: names[i]!, roleIds: [role] }))
  const members = users.map(({ id, roleIds }) => ({ userId: id, projectId, roleIds }))
  const presence: ProjectPresence[] = keys.map((userId, i) => ({
    projectId,
    userId,
    online: i < 6,
    status: i >= 6 ? 'offline' : i === 2 ? 'busy' : 'online',
    lastSeenAt: '2026-04-15T10:00:00+03:30',
  }))
  const roles: Role[] = keys.map((id) => ({
    id,
    permissionIds: [...new Set(grants[id].flatMap((p) => [p, p.split('.')[0] + '.read']))],
  }))
  const permissions = Array.from(new Set(roles.flatMap((r) => r.permissionIds)), (id) => {
    const [domain, action] = id.split('.')
    return { id, domain, action } as Permission
  })
  return { users, members, presence, roles, permissions }
}
