import { uuid } from '../utils/crypto'
import { type Actor, type Role, type RoleId, type User, roleLabels } from '../types/rbac'
import { pages } from '../router/pages'
import { allowed, builtIn, modules, normalizeRole } from './permissions'
import { transaction, type Database } from './mockDb'
import { normalizeUsername } from './seedAccess'
import { hashPassword } from '../utils/password'
import { latinDigits } from '../utils/persian'

export interface CreateUserInput {
  fullName: string
  username: string
  password: string
  phone?: string
  email?: string
  roleId: RoleId
  projectIds: string[]
  isActive?: boolean
  mustChangePassword?: boolean
}

export interface CredentialsHandoff {
  userId: string
  fullName: string
  username: string
  password: string
  mustChangePassword: boolean
}

export function requireAdmin(data: Database, actor: Actor) {
  if (
    actor.role !== 'systemAdmin' ||
    !data.users.some(
      (u) => u.id === actor.userId && u.isActive !== false && u.roleIds.includes('systemAdmin'),
    ) ||
    !data.members.some(
      (m) =>
        m.projectId === actor.projectId && m.userId === actor.userId && m.roleIds.includes('systemAdmin'),
    )
  )
    throw new Error('دسترسی فقط برای مدیر سامانه مجاز است.')
}

function activeAdminUserIds(data: Database) {
  return new Set(
    data.members
      .filter((m) => m.roleIds.includes('systemAdmin'))
      .map((m) => m.userId)
      .filter((id) => data.users.some((u) => u.id === id && u.isActive !== false)),
  )
}

export function checkAccess(data: Database) {
  const ids = new Set(data.roles.map((r) => r.id))
  if (ids.size !== data.roles.length || Object.keys(roleLabels).some((id) => !ids.has(id as RoleId)))
    throw new Error('نقش‌های پایه باید حفظ شوند.')
  const uniqueUsers = new Set(data.users.map((u) => u.id))
  const uniqueUsernames = new Set(
    data.users.map((u) => (u.username ? normalizeUsername(u.username) : '')).filter(Boolean),
  )
  const withUsernameCount = data.users.filter((u) => u.username?.trim()).length
  const assignments = new Set(data.members.map((m) => JSON.stringify([m.projectId, m.userId])))
  if (
    uniqueUsers.size !== data.users.length ||
    uniqueUsernames.size !== withUsernameCount ||
    assignments.size !== data.members.length
  )
    throw new Error('کاربر، نام کاربری یا عضویت تکراری است.')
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
  if (activeAdminUserIds(data).size === 0)
    throw new Error('حداقل یک مدیر سامانه فعال باید در سیستم باقی بماند.')
}

export function landingFor(role: Role | undefined, disabled: string[]) {
  const target = pages.find((p) => p.path === role?.landing)
  return target && allowed(role, disabled, target.permission) ? target.path : 'profile'
}

export async function createUser(actor: Actor, input: CreateUserInput): Promise<CredentialsHandoff> {
  const fullName = input.fullName.trim()
  const username = normalizeUsername(latinDigits(input.username))
  const password = input.password
  if (!fullName) throw new Error('نام و نام خانوادگی کاربر را وارد کنید.')
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    throw new Error('نام کاربری باید بین ۳ تا ۳۲ کاراکتر لاتین، عدد یا . _ - باشد.')
  }
  if (password.trim().length < 6) throw new Error('رمز عبور اولیه باید حداقل ۶ کاراکتر باشد.')

  const { hash, salt } = await hashPassword(password)
  const phone = input.phone ? latinDigits(input.phone).trim() : undefined
  const email = input.email ? input.email.trim().toLowerCase() : undefined
  const isActive = input.isActive ?? true
  const mustChangePassword = input.mustChangePassword ?? true
  const projectIds = [...new Set(input.projectIds)]

  const user = transaction((data) => {
    requireAdmin(data, actor)
    if (!data.roles.some((r) => r.id === input.roleId)) throw new Error('نقش انتخاب‌شده معتبر نیست.')
    if (projectIds.some((pid) => !data.projects.some((p) => p.id === pid)))
      throw new Error('پروژه انتخاب‌شده معتبر نیست.')
    if (data.users.some((u) => normalizeUsername(u.username ?? '') === username))
      throw new Error('این نام کاربری قبلاً ثبت شده است.')

    const id = `user:${uuid()}`
    const created: User = {
      id,
      fullName,
      username,
      passwordHash: hash,
      passwordSalt: salt,
      isActive,
      mustChangePassword,
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      roleIds: [input.roleId],
    }
    data.users.push(created)

    const now = new Date().toISOString()
    for (const projectId of projectIds) {
      data.members.push({ userId: id, projectId, roleIds: [input.roleId] })
      data.presence.push({
        userId: id,
        projectId,
        online: false,
        status: 'offline',
        lastSeenAt: now,
      })
    }

    checkAccess(data)
    return created
  })

  return {
    userId: user.id,
    fullName: user.fullName,
    username,
    password,
    mustChangePassword,
  }
}

export async function resetUserPassword(
  actor: Actor,
  userId: string,
  newPassword: string,
  mustChangePassword = true,
): Promise<CredentialsHandoff> {
  if (newPassword.trim().length < 6) throw new Error('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.')
  const { hash, salt } = await hashPassword(newPassword)

  const user = transaction((data) => {
    requireAdmin(data, actor)
    const found = data.users.find((u) => u.id === userId)
    if (!found) throw new Error('کاربر یافت نشد.')
    found.passwordHash = hash
    found.passwordSalt = salt
    found.mustChangePassword = mustChangePassword
    return found
  })

  return {
    userId: user.id,
    fullName: user.fullName,
    username: user.username ?? user.id,
    password: newPassword,
    mustChangePassword,
  }
}

export async function setUserActive(actor: Actor, userId: string, isActive: boolean) {
  return transaction((data) => {
    requireAdmin(data, actor)
    const user = data.users.find((u) => u.id === userId)
    if (!user) throw new Error('کاربر یافت نشد.')
    if (!isActive && userId === actor.userId)
      throw new Error('امکان غیرفعال‌سازی حساب کاربری فعال خودتان وجود ندارد.')
    user.isActive = isActive
    if (!isActive) {
      for (const p of data.presence) {
        if (p.userId === userId) {
          p.online = false
          p.status = 'offline'
        }
      }
    }
    checkAccess(data)
    requireAdmin(data, actor)
    return user
  })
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
      id: `custom:${uuid()}`,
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
    const memberRoles = [...new Set(data.members.filter((m) => m.userId === userId).flatMap((m) => m.roleIds))]
    if (memberRoles.length) user.roleIds = memberRoles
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
