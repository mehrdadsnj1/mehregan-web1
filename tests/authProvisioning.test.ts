import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory } from 'vue-router'
import { createMehreganApp } from '../src/app'
import { useAuth } from '../src/stores/auth'
import { useProject } from '../src/stores/project'
import { createUser, resetUserPassword, setUserActive } from '../src/services/access'
import { changePassword, clearPersistedSession, login, logout } from '../src/services/auth'
import { createSnapshot, restoreSnapshot } from '../src/services/backup'
import { inspect, read, resetDemoData } from '../src/services/mockDb'
import { DEMO_PASSWORD } from '../src/services/seedAccess'
import { hashPassword, hashPasswordSync, verifyPassword } from '../src/utils/password'
import type { Actor } from '../src/types/rbac'

const adminActor = (projectId: string): Actor => ({
  userId: 'systemAdmin',
  role: 'systemAdmin',
  projectId,
})

const pmActor = (projectId: string): Actor => ({
  userId: 'projectManager',
  role: 'projectManager',
  projectId,
})

describe('authentication, login screen and system admin user provisioning', () => {
  beforeEach(async () => {
    clearPersistedSession(false)
    await resetDemoData()
  })

  afterEach(() => {
    clearPersistedSession(false)
    vi.unstubAllGlobals()
  })

  it('renders the standalone Stitch login screen on /login when unauthenticated', async () => {
    const { app, router, pinia } = createMehreganApp(createMemoryHistory())
    const auth = useAuth(pinia)
    await auth.logout()
    await router.push('/login')
    await router.isReady()
    const html = await renderToString(app)
    expect(html).toContain('ورود به سامانه')
    expect(html).toContain('MEHREGAN')
    expect(html).toContain('نام کاربری یا شماره موبایل')
    expect(html).toContain('architectural-canvas')
    expect(html).not.toContain('منوی اصلی')
  })

  it('hashes passwords with salt and falls back cleanly without crypto.subtle', async () => {
    const { hash, salt } = await hashPassword('Secret#2026')
    expect(hash).not.toContain('Secret#2026')
    expect(hash).toBe(hashPasswordSync('Secret#2026', salt))
    expect(await verifyPassword('Secret#2026', salt, hash)).toBe(true)
    expect(await verifyPassword('WrongPass', salt, hash)).toBe(false)

    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
    const fallback = await hashPassword('Fallback#99', salt)
    expect(fallback.hash).toBe(hashPasswordSync('Fallback#99', salt))
  })

  it('allows System Admin to create users, rejects duplicates and non-admins, and never stores plaintext', async () => {
    const projects = await read('projects')
    const projectId = projects[0]!.id

    await expect(
      createUser(pmActor(projectId), {
        fullName: 'کاربر غیرمجاز',
        username: 'unauth.user',
        password: 'Password@1',
        roleId: 'siteSupervisor',
        projectIds: [projectId],
      }),
    ).rejects.toThrow('دسترسی فقط برای مدیر سامانه مجاز است.')

    const created = await createUser(adminActor(projectId), {
      fullName: 'محمدرضا کریمی',
      username: 'M.Karimi',
      password: 'InitPass@1405',
      phone: '09128887766',
      roleId: 'warehouseKeeper',
      projectIds: [projectId],
      isActive: true,
      mustChangePassword: true,
    })

    expect(created.username).toBe('m.karimi')
    expect(created.password).toBe('InitPass@1405')

    const db = inspect()
    const serialized = JSON.stringify(db)
    expect(serialized).not.toContain('InitPass@1405')
    expect(db.members.some((m) => m.userId === created.userId && m.projectId === projectId)).toBe(true)
    expect(db.presence.some((p) => p.userId === created.userId && p.projectId === projectId)).toBe(true)

    await expect(
      createUser(adminActor(projectId), {
        fullName: 'تکراری',
        username: 'm.karimi',
        password: 'Another@1405',
        roleId: 'siteSupervisor',
        projectIds: [projectId],
      }),
    ).rejects.toThrow('این نام کاربری قبلاً ثبت شده است.')
  })

  it('enforces real login, wrong password rejection, deactivated-account blocking, and forced password change', async () => {
    const projectId = (await read('projects'))[0]!.id
    const created = await createUser(adminActor(projectId), {
      fullName: 'الهام نوری',
      username: 'e.nouri',
      password: 'FirstPass@1',
      roleId: 'siteSupervisor',
      projectIds: [projectId],
      isActive: true,
      mustChangePassword: true,
    })

    await expect(login('e.nouri', 'WrongPass@1')).rejects.toThrow('نام کاربری یا رمز عبور نادرست است.')

    const res = await login('e.nouri', 'FirstPass@1', false)
    expect(res.user.id).toBe(created.userId)
    expect(res.user.mustChangePassword).toBe(true)
    expect(res.user.lastLoginAt).toBeTruthy()
    expect(inspect().presence.find((p) => p.userId === created.userId)?.online).toBe(true)

    await expect(changePassword(created.userId, 'WrongCurrent', 'NewPass@2')).rejects.toThrow('نادرست')
    const updated = await changePassword(created.userId, 'FirstPass@1', 'NewPass@2')
    expect(updated.mustChangePassword).toBe(false)

    await logout(created.userId)
    expect(inspect().presence.find((p) => p.userId === created.userId)?.online).toBe(false)

    await expect(login('e.nouri', 'FirstPass@1')).rejects.toThrow('نام کاربری یا رمز عبور نادرست است.')
    const relogged = await login('e.nouri', 'NewPass@2')
    expect(relogged.user.id).toBe(created.userId)

    await setUserActive(adminActor(projectId), created.userId, false)
    await expect(login('e.nouri', 'NewPass@2')).rejects.toThrow('حساب کاربری شما غیرفعال شده است.')
  })

  it('enforces anti-lockout protection and password reset flow', async () => {
    const projectId = (await read('projects'))[0]!.id
    await expect(setUserActive(adminActor(projectId), 'systemAdmin', false)).rejects.toThrow(
      'امکان غیرفعال‌سازی حساب کاربری فعال خودتان وجود ندارد.',
    )

    const secondAdmin = await createUser(adminActor(projectId), {
      fullName: 'مدیر دوم',
      username: 'admin2',
      password: 'AdminTwo@1',
      roleId: 'systemAdmin',
      projectIds: [projectId],
      mustChangePassword: false,
    })

    const reset = await resetUserPassword(adminActor(projectId), secondAdmin.userId, 'ResetPass@99', true)
    expect(reset.mustChangePassword).toBe(true)
    const logged = await login('admin2', 'ResetPass@99')
    expect(logged.user.mustChangePassword).toBe(true)
  })

  it('enforces route guards, permission-aware redirects, forced change lock, and session reload persistence', async () => {
    const storage = new Map<string, string>()
    const session = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    })
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => session.set(k, v),
      removeItem: (k: string) => session.delete(k),
    })

    const projectId = (await read('projects'))[0]!.id
    await createUser(adminActor(projectId), {
      fullName: 'انباردار جدید',
      username: 'wh.new',
      password: 'WhPass@1405',
      roleId: 'warehouseKeeper',
      projectIds: [projectId],
      mustChangePassword: true,
    })

    const { router, pinia } = createMehreganApp(createMemoryHistory())
    const auth = useAuth(pinia)
    const projectStore = useProject(pinia)

    await auth.logout()
    await router.push('/settings')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/settings')

    await auth.login('wh.new', 'WhPass@1405', true)
    expect(auth.mustChangePassword).toBe(true)
    await router.push('/warehouse')
    expect(router.currentRoute.value.name).toBe('login')

    await auth.changePassword('WhPass@1405', 'WhNewPass@1405')
    expect(auth.mustChangePassword).toBe(false)

    // Unauthorized redirect (/settings for warehouseKeeper) and external redirect must fall back to landing
    expect(auth.resolveSafeRedirect('/settings')).toEqual({ name: 'warehouse' })
    expect(auth.resolveSafeRedirect('//evil.example')).toEqual({ name: 'warehouse' })
    expect(auth.resolveSafeRedirect('/warehouse')).toBe('/warehouse')

    await router.push('/login?redirect=/settings')
    expect(router.currentRoute.value.name).toBe('warehouse')
    expect(projectStore.selected).toBe(projectId)

    // Reload persistence: new app instance restores authenticated session from localStorage
    const reloaded = createMehreganApp(createMemoryHistory())
    await reloaded.router.push('/')
    const reloadedAuth = useAuth(reloaded.pinia)
    expect(reloadedAuth.authenticated).toBe(true)
    expect(reloadedAuth.user?.username).toBe('wh.new')
    expect(reloaded.router.currentRoute.value.name).toBe('warehouse')

    // Resetting demo data while custom user is logged in reconciles cleanly to /login
    await resetDemoData()
    await reloaded.router.push('/profile')
    expect(reloadedAuth.authenticated).toBe(false)
    expect(reloaded.router.currentRoute.value.name).toBe('login')
  })

  it('migrates legacy backups without auth fields on restoreSnapshot', async () => {
    const projectId = (await read('projects'))[0]!.id
    const snap = await createSnapshot(adminActor(projectId), ['users'])
    const legacy = structuredClone(snap)
    legacy.setupVersion = 5
    for (const u of legacy.data.users ?? []) {
      delete u.username
      delete u.passwordHash
      delete u.passwordSalt
      delete u.isActive
      delete u.mustChangePassword
    }

    await restoreSnapshot(adminActor(projectId), legacy, ['users'])
    const restored = await login('admin', DEMO_PASSWORD)
    expect(restored.userId).toBe('systemAdmin')
  })
})
