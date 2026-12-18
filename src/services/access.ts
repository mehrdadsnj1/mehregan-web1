import { type Actor, type Role, type RoleId, roleLabels } from '../types/rbac'
import { pages } from '../router/pages'
import { allowed, builtIn, modules, normalizeRole } from './permissions'
import { transaction, type Database } from './mockDb'

export function requireAdmin(data: Database, actor: Actor) {
  if (
    actor.role !== 'systemAdmin' ||
    !data.users.some((u) => u.id === actor.userId && u.roleIds.includes('systemAdmin')) ||
    !data.members.some(
      (m) =>
        m.projectId === actor.projectId && m.userId === actor.userId && m.roleIds.includes('systemAdmin'),
    )
  )
    throw new Error('دسترسی فقط برای مدیر سامانه مجاز است.')
}
export function checkAccess(data: Database) {
  const ids = new Set(data.roles.map((r) => r.id))
  if (ids.size !== data.roles.length || Object.keys(roleLabels).some((id) => !ids.has(id as RoleId)))
    throw new Error('نقش‌های پایه باید حفظ شوند.')
  const uniqueUsers = new Set(data.users.map((u) => u.id))
  const assignments = new Set(data.members.map((m) => JSON.stringify([m.projectId, m.userId])))
  if (uniqueUsers.size !== data.users.length || assignments.size !== data.members.length)
    throw new Error('کاربر یا عضویت تکراری است.')
  for (const user of data.users)
    if (user.roleIds.some((r) => !ids.has(r))) throw new Error('نقش کاربر معتبر نیست.')
  for (const member of data.members) {
    const user = data.users.find((u) => u.id === member.userId)
    if (
      !user ||
      member.roleIds.some((r) => !user.roleIds.includes(r)) ||
      !data.projects.some((p) => p.id === member.projectId)
    )
      throw new Error('تخصیص کاربر یا پروژه معتبر نیست.')
  }
  if (!data.members.some((m) => m.roleIds.includes('systemAdmin')))
    throw new Error('پروژه باید مدیر سامانه داشته باشد.')
}
export function landingFor(role: Role | undefined, disabled: string[]) {
  const target = pages.find((p) => p.path === role?.landing)
  return target && allowed(role, disabled, target.permission) ? target.path : 'profile'
}
export async function saveRole(actor: Actor, role: Role) {
  return transaction((data) => {
    requireAdmin(data, actor)
    const index = data.roles.findIndex((r) => r.id === role.id)
    if (index < 0) throw new Error('نقش یافت نشد.')
    const next = normalizeRole(role)
    next.landing = landingFor(next, data.disabledModules)
    data.roles[index] = next
    return next
  })
}
export async function createRole(actor: Actor, name: string) {
  return transaction((data) => {
    requireAdmin(data, actor)
    if (!name.trim() || data.roles.some((r) => r.name === name.trim()))
      throw new Error('نام نقش خالی یا تکراری است.')
    const role: Role = {
      id: `custom:${crypto.randomUUID()}`,
      name: name.trim(),
      landing: 'profile',
      permissionIds: [],
    }
    data.roles.push(role)
    return role
  })
}
export async function deleteRole(actor: Actor, id: RoleId) {
  transaction((data) => {
    requireAdmin(data, actor)
    if (builtIn(id)) throw new Error('حذف نقش پایه مجاز نیست.')
    if (data.users.some((u) => u.roleIds.includes(id))) throw new Error('ابتدا تخصیص این نقش را حذف کنید.')
    data.roles = data.roles.filter((r) => r.id !== id)
  })
}
export async function updateAssignments(actor: Actor, userId: string, projectId: string, roles: RoleId[]) {
  transaction((data) => {
    requireAdmin(data, actor)
    const user = data.users.find((u) => u.id === userId)
    if (!user || !data.projects.some((p) => p.id === projectId)) throw new Error('کاربر یا پروژه یافت نشد.')
    data.members = data.members.filter((m) => m.projectId !== projectId || m.userId !== userId)
    const roleIds = [...new Set(roles)]
    if (roleIds.length) data.members.push({ userId, projectId, roleIds })
    user.roleIds = [...new Set(data.members.filter((m) => m.userId === userId).flatMap((m) => m.roleIds))]
    const present = data.presence.find((p) => p.userId === userId && p.projectId === projectId)
    if (!roleIds.length) data.presence = data.presence.filter((p) => p !== present)
    else if (!present)
      data.presence.push({
        userId,
        projectId,
        status: 'offline',
        online: false,
        lastSeenAt: new Date().toISOString(),
      })
    checkAccess(data)
    requireAdmin(data, actor)
  })
}
export async function setModuleEnabled(actor: Actor, id: string, enabled: boolean) {
  transaction((data) => {
    requireAdmin(data, actor)
    if (id === 'settings' || !modules.some((m) => m.id === id)) throw new Error('این ماژول قابل تغییر نیست.')
    data.disabledModules = data.disabledModules.filter((m) => m !== id)
    if (!enabled) data.disabledModules.push(id)
  })
}
