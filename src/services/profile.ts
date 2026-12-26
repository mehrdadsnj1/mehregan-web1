import { openChannel } from '../utils/browser'
import { transaction } from './mockDb'
import type { Actor, ProjectMember, ProjectPresence, Role, User } from '../types/rbac'
import type { Colleague, Preferences, PresenceStatus, ProfileFields } from '../types/profile'

export async function updateProfile(actor: Actor, fields: Partial<ProfileFields>) {
  transaction((db) => {
    const user = db.users.find((u) => u.id === actor.userId)
    if (!user) throw new Error('کاربر یافت نشد.')
    if (fields.fullName !== undefined && !fields.fullName.trim())
      throw new Error('نام و نام خانوادگی الزامی است.')
    if (fields.fullName !== undefined) user.fullName = fields.fullName.trim()
    if (fields.phone !== undefined)
      user.phone = fields.phone.trim().replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 1776))
    if (fields.email !== undefined) user.email = fields.email.trim()
    for (const key of ['avatarUrl', 'signatureUrl'] as const) {
      if (!(key in fields)) continue
      const value = fields[key]
      if (value && (!/^data:image\/(webp|jpeg|png);base64,/.test(value) || value.length > 135000))
        throw new Error('تصویر معتبر نیست.')
      if (value) user[key] = value
      else delete user[key]
    }
  })
}
export async function updatePreferences(actor: Actor, value: Preferences) {
  transaction((db) => {
    const user = db.users.find((u) => u.id === actor.userId)
    if (!user) throw new Error('کاربر یافت نشد.')
    user.preferences = { ...value }
  })
}
export async function updatePresence({ userId, projectId }: Actor, status: PresenceStatus) {
  transaction((db) => {
    if (!db.members.some((m) => m.userId === userId && m.projectId === projectId))
      throw new Error('عضویت پروژه یافت نشد.')
    const row = db.presence.find((p) => p.userId === userId && p.projectId === projectId)
    const next = {
      userId,
      projectId,
      status,
      online: status !== 'offline',
      lastSeenAt: new Date().toISOString(),
      activity: status === 'busy' ? 'بازدید کارگاه' : status === 'online' ? 'در دسترس' : 'آفلاین',
    }
    if (row) Object.assign(row, next)
    else db.presence.push(next)
  })
}
export async function listSessions() {
  return [
    { id: 'browser', name: 'مرورگر این دستگاه', current: true },
    { id: 'mobile', name: 'تلفن همراه کارگاه', current: false },
  ]
}
export function directory(
  projectId: string,
  users: User[],
  members: ProjectMember[],
  roles: Role[],
  presence: ProjectPresence[],
): Colleague[] {
  return members
    .filter((m) => m.projectId === projectId)
    .flatMap((m) => {
      const user = users.find((u) => u.id === m.userId)
      if (!user) return []
      const row = presence.find((p) => p.projectId === projectId && p.userId === user.id)
      const status = row?.status ?? (row?.online ? 'online' : 'offline')
      const roleName = roles
        .filter((r) => m.roleIds.includes(r.id))
        .map((r) => r.name)
        .join('، ')
      const site = m.roleIds.some((r) =>
        ['siteSupervisor', 'executiveManager', 'warehouseKeeper'].includes(r),
      )
      return [
        {
          user,
          status,
          roleName,
          site,
          activity: status === 'offline' ? 'آفلاین' : (row?.activity ?? 'در دسترس'),
        },
      ]
    })
}
export function filterDirectory(rows: Colleague[], term: string, group: string) {
  return rows.filter(
    (r) =>
      (r.user.fullName + ' ' + r.roleName).includes(term.trim()) &&
      (group === 'all' ||
        (group === 'online' && r.status !== 'offline') ||
        (group === 'site' && r.site) ||
        (group === 'office' && !r.site)),
  )
}

// Page activity is ephemeral. It must not be written into a restored presence snapshot.
export function connectActivity(
  projectId: string,
  userId: string,
  title: string,
  receive: (id: string, name: string) => void,
) {
  const channel = openChannel('mehregan.activity.' + projectId)
  if (!channel) return
  function announce(name: string) {
    if (userId) channel?.postMessage({ id: userId, name })
  }
  function leave() {
    announce('')
  }
  channel.onmessage = ({ data }) => {
    if (data === 'joining') announce(title)
    else if (typeof data?.id === 'string' && typeof data?.name === 'string') receive(data.id, data.name)
  }
  channel.postMessage('joining')
  announce(title)
  window.addEventListener('pagehide', leave)
  return () => {
    window.removeEventListener('pagehide', leave)
    leave()
    channel.close()
  }
}
