import { demoSwitcherEnabled } from '../demoSwitcher'
import { inspect, requireMock, transaction } from './mockDb'
import { latinDigits } from '../utils/persian'
import { hashPassword, verifyPassword } from '../utils/password'
import { normalizeUsername } from './seedAccess'
import type { RoleId, User } from '../types/rbac'

export const SESSION_KEY = 'mehregan.session'
export const LOGGED_OUT_KEY = 'mehregan.loggedOut'

export interface PersistedSession {
  userId: string
  role: RoleId
  projectId: string
}

export interface AuthResult extends PersistedSession {
  user: User
}

function normalizeIdentity(value: string) {
  return normalizeUsername(latinDigits(value))
}

export function readPersistedSession(): PersistedSession | null {
  requireMock()
  try {
    const raw =
      globalThis.sessionStorage?.getItem(SESSION_KEY) ?? globalThis.localStorage?.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedSession>
    if (typeof parsed.userId === 'string' && typeof parsed.role === 'string') {
      return {
        userId: parsed.userId,
        role: parsed.role as RoleId,
        projectId: typeof parsed.projectId === 'string' ? parsed.projectId : '',
      }
    }
  } catch {
    // ignore malformed storage
  }
  return null
}

export function persistSession(session: PersistedSession, remember: boolean) {
  requireMock()
  const payload = JSON.stringify(session)
  globalThis.sessionStorage?.removeItem(LOGGED_OUT_KEY)
  if (remember) {
    globalThis.localStorage?.setItem(SESSION_KEY, payload)
    globalThis.sessionStorage?.removeItem(SESSION_KEY)
  } else {
    globalThis.sessionStorage?.setItem(SESSION_KEY, payload)
    globalThis.localStorage?.removeItem(SESSION_KEY)
  }
}

export function clearPersistedSession(markLoggedOut = true) {
  requireMock()
  if (markLoggedOut) globalThis.sessionStorage?.setItem(LOGGED_OUT_KEY, '1')
  globalThis.sessionStorage?.removeItem(SESSION_KEY)
  globalThis.localStorage?.removeItem(SESSION_KEY)
  if (demoSwitcherEnabled) {
    globalThis.sessionStorage?.removeItem('mehregan.demoRole')
    globalThis.sessionStorage?.removeItem('mehregan.demoUser')
  }
}

export async function login(identity: string, password: string, remember = true): Promise<AuthResult> {
  const key = normalizeIdentity(identity)
  if (!key) throw new Error('نام کاربری را وارد کنید.')
  if (!password) throw new Error('رمز عبور را وارد کنید.')

  const db = inspect()
  const candidate = db.users.find((u) => {
    const username = u.username ? normalizeIdentity(u.username) : ''
    const phone = u.phone ? normalizeIdentity(u.phone) : ''
    const email = u.email ? normalizeIdentity(u.email) : ''
    const id = normalizeIdentity(u.id)
    return key === username || key === phone || key === email || key === id
  })

  if (!candidate) throw new Error('نام کاربری یا رمز عبور نادرست است.')

  const valid = await verifyPassword(password, candidate.passwordSalt, candidate.passwordHash)
  if (!valid) throw new Error('نام کاربری یا رمز عبور نادرست است.')

  if (candidate.isActive === false) throw new Error('حساب کاربری شما غیرفعال شده است.')

  const membership = db.members.find((m) => m.userId === candidate.id && m.roleIds.length > 0)
  const role = (membership?.roleIds[0] ?? candidate.roleIds[0]) as RoleId | undefined
  if (!role) throw new Error('هیچ نقش فعالی برای این حساب کاربری تعریف نشده است.')

  const projectId = membership?.projectId ?? ''
  const now = new Date().toISOString()

  const updated = transaction((draft) => {
    const user = draft.users.find((u) => u.id === candidate.id)
    if (!user) throw new Error('حساب کاربری یافت نشد.')
    user.lastLoginAt = now
    for (const p of draft.presence) {
      if (p.userId === user.id) {
        p.online = true
        p.status = 'online'
        p.lastSeenAt = now
      }
    }
    return user
  })

  const session: PersistedSession = { userId: updated.id, role, projectId }
  persistSession(session, remember)
  return { ...session, user: updated }
}

export async function logout(userId?: string): Promise<void> {
  clearPersistedSession(true)
  if (!userId) return
  const now = new Date().toISOString()
  transaction((draft) => {
    for (const p of draft.presence) {
      if (p.userId === userId) {
        p.online = false
        p.status = 'offline'
        p.lastSeenAt = now
      }
    }
  })
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<User> {
  if (!currentPassword) throw new Error('رمز عبور فعلی را وارد کنید.')
  if (newPassword.trim().length < 6) throw new Error('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.')
  if (currentPassword === newPassword) throw new Error('رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.')

  const db = inspect()
  const existing = db.users.find((u) => u.id === userId)
  if (!existing) throw new Error('حساب کاربری یافت نشد.')

  const ok = await verifyPassword(currentPassword, existing.passwordSalt, existing.passwordHash)
  if (!ok) throw new Error('رمز عبور فعلی نادرست است.')

  const { hash, salt } = await hashPassword(newPassword)
  return transaction((draft) => {
    const user = draft.users.find((u) => u.id === userId)
    if (!user) throw new Error('حساب کاربری یافت نشد.')
    user.passwordHash = hash
    user.passwordSalt = salt
    user.mustChangePassword = false
    return user
  })
}

export async function requestPasswordReset(identity: string): Promise<string> {
  requireMock()
  const key = normalizeIdentity(identity)
  if (!key) throw new Error('نام کاربری یا شماره موبایل خود را وارد کنید.')
  return 'درخواست بازیابی رمز عبور ثبت شد. لطفاً برای دریافت رمز جدید با مدیر سامانه هماهنگ کنید.'
}
