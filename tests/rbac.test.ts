import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { nextTick } from 'vue'
import { createMehreganApp } from '../src/app'
import { useAuth } from '../src/stores/auth'
import { read, resetDemoData } from '../src/services/mockDb'
import { createRole, deleteRole, saveRole, setModuleEnabled, updateAssignments } from '../src/services/access'
import { roleLabels, type Actor, type RoleKey } from '../src/types/rbac'
import { projectId } from '../src/services/planning'
const admin: Actor = { userId: 'systemAdmin', role: 'systemAdmin', projectId }
const pm: Actor = { userId: 'projectManager', role: 'projectManager', projectId }
beforeEach(resetDemoData)

it('keeps settings exclusive, rejects non-admin mutations and protects all eight workflow roles', async () => {
  const roles = await read('roles')
  const root = await saveRole(admin, { ...roles[0]!, permissionIds: [] })
  for (const a of ['read', 'create', 'update', 'approve', 'delete'])
    expect(root.permissionIds).toContain('settings.' + a)
  const role = await saveRole(admin, {
    ...roles[1]!,
    landing: 'settings',
    permissionIds: ['settings.read', 'rbac.update', 'backup.restore'],
  })
  expect(role.permissionIds).toEqual([])
  expect(role.landing).toBe('profile')
  await expect(createRole(pm, 'آزمایشی')).rejects.toThrow()
  await expect(saveRole({ ...pm, role: 'systemAdmin' }, root)).rejects.toThrow()
  await expect(setModuleEnabled(admin, 'settings', false)).rejects.toThrow()
  await expect(updateAssignments(admin, admin.userId, projectId, [])).rejects.toThrow()
  for (const key of Object.keys(roleLabels) as RoleKey[])
    await expect(deleteRole(admin, key)).rejects.toThrow()
  expect(await read('members')).toHaveLength(8)
})
it('refreshes Pinia, landing routes and deep link protection immediately after changes', async () => {
  const { router, pinia } = createMehreganApp(createMemoryHistory())
  await router.push('/settings')
  const auth = useAuth(pinia)
  expect(router.currentRoute.value.name).toBe('dashboard')
  expect(auth.can('settings.read')).toBe(false)
  const role = (await read('roles')).find((r) => r.id === pm.role)!
  await saveRole(admin, { ...role, permissionIds: ['gantt.read'], landing: 'gantt' })
  await nextTick()
  expect(auth.can('dashboard.read')).toBe(false)
  expect(auth.can('gantt.read')).toBe(true)
  await router.push('/warehouse')
  expect(router.currentRoute.value.name).toBe('gantt')
  await setModuleEnabled(admin, 'gantt', false)
  expect(auth.can('gantt.read')).toBe(false)
  await router.push('/')
  expect(router.currentRoute.value.name).toBe('profile')
  await setModuleEnabled(admin, 'gantt', true)
  await router.push('/')
  expect(router.currentRoute.value.name).toBe('gantt')
})
it('persists custom permissions and the landing page and handles project membership', async () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    setItem: (k: string, v: string) => values.set(k, v),
    getItem: (k: string) => values.get(k),
  })
  try {
    const role = await createRole(admin, 'ناظر')
    await saveRole(admin, { ...role, permissionIds: ['wbs.read'], landing: 'wbs' })
    await updateAssignments(admin, pm.userId, projectId, [pm.role, role.id])
    const { router, pinia } = createMehreganApp(createMemoryHistory())
    await router.push('/')
    const auth = useAuth(pinia)
    auth.switchRole(role.id)
    expect(auth.user?.id).toBe(pm.userId)
    expect(auth.can('wbs.read')).toBe(true)
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('wbs')
    await expect(deleteRole(admin, role.id)).rejects.toThrow()
    vi.resetModules()
    const reopened = await import('../src/services/mockDb')
    expect(await reopened.read('roles')).toContainEqual({
      ...role,
      permissionIds: ['wbs.read'],
      landing: 'wbs',
    })
    await updateAssignments(admin, pm.userId, projectId, [pm.role])
    expect(auth.can('wbs.read')).toBe(false)
    await deleteRole(admin, role.id)
    expect(await read('roles')).toHaveLength(8)
  } finally {
    vi.unstubAllGlobals()
  }
})
it('migrates the previous demo grants without discarding edited users', async () => {
  const users = await read('users')
  users[1]!.fullName = 'نام قبلی'
  const roles = (await read('roles')).map(({ id, permissionIds }) => ({
    id,
    permissionIds: id === 'projectManager' ? [...permissionIds, 'settings.read'] : permissionIds,
  }))
  const old = JSON.stringify({
    users,
    roles,
    projects: await read('projects'),
    members: await read('members'),
  })
  vi.stubGlobal('localStorage', { getItem: () => old })
  try {
    vi.resetModules()
    const db = await import('../src/services/mockDb')
    expect((await db.read('users'))[1]?.fullName).toBe('نام قبلی')
    const migrated = (await db.read('roles'))[1]!
    expect(migrated.permissionIds).not.toContain('settings.read')
    expect(migrated.landing).toBe('dashboard')
  } finally {
    vi.unstubAllGlobals()
  }
})
