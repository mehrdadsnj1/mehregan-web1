import { demoSwitcherEnabled } from '../demoSwitcher'
import { computed, nextTick, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useQueryClient } from '@tanstack/vue-query'
import { useDomain, domainQuery, sessionReady } from '../services'
import { apiClient, ApiError } from '../services/apiClient'
import { isApi } from '../services/config'
import { currentSession } from '../services/adapters/api/account'
import { disconnectRealtime } from '../services/realtime'
import { useProject } from './project'
import { allowed } from '../services/permissions'
import { landingFor } from '../services/access'
import {
  changePassword as changeUserPassword,
  login as loginService,
  logout as logoutService,
} from '../services/adapters'
import {
  clearPersistedSession,
  LOGGED_OUT_KEY,
  readPersistedSession,
  type AuthResult,
} from '../services/auth'
import { pages } from '../router/pages'
import type { Actor, RoleId } from '../types/rbac'

const isTestEnv = !isApi && import.meta.env.MODE === 'test'

export const useAuth = defineStore('auth', () => {
  const project = useProject()
  const cache = useQueryClient()
  const { data: users } = useDomain('users')
  const { data: members } = useDomain('members')
  const { data: roles } = useDomain('roles')
  const { data: disabled } = useDomain('disabledModules')

  const saved = isApi ? null : readPersistedSession()
  const devRole = demoSwitcherEnabled && globalThis.sessionStorage?.getItem('mehregan.demoRole')
  const devUser = demoSwitcherEnabled && globalThis.sessionStorage?.getItem('mehregan.demoUser')
  const loggedOutFlag = !isApi && globalThis.sessionStorage?.getItem(LOGGED_OUT_KEY) === '1'

  const authenticated = ref(Boolean(saved) || Boolean(devRole && devUser) || (isTestEnv && !loggedOutFlag))
  const activeRole = ref<RoleId>(
    ((devRole || saved?.role || (isTestEnv ? 'projectManager' : '')) as RoleId) || 'projectManager',
  )
  const role = computed({ get: () => activeRole.value, set: (id: RoleId) => switchRole(id) })
  const userId = ref(devUser || saved?.userId || (isTestEnv ? 'projectManager' : ''))

  const accessibleProjects = computed(
    () =>
      members.value
        ?.filter((m) => m.userId === userId.value && m.roleIds.includes(role.value))
        .map((m) => m.projectId) ?? [],
  )
  const assignments = computed(() => members.value?.filter((m) => m.projectId === project.active?.id) ?? [])

  function syncProjectSelection(preferredProjectId?: string) {
    const allowedIds =
      members.value
        ?.filter((m) => m.userId === userId.value && m.roleIds.includes(activeRole.value))
        .map((m) => m.projectId) ?? []
    if (preferredProjectId && allowedIds.includes(preferredProjectId)) {
      project.selected = preferredProjectId
      return
    }
    if (project.selected && allowedIds.includes(project.selected)) return
    project.selected = allowedIds[0] ?? ''
  }

  function switchRole(id: RoleId, preferred?: string) {
    if (isApi) return
    const candidates = assignments.value.filter((m) => m.roleIds.includes(id))
    const nextUserId =
      candidates.find((m) => m.userId === (preferred ?? id))?.userId ?? candidates[0]?.userId ?? ''
    authenticated.value = true
    activeRole.value = id
    userId.value = nextUserId
    globalThis.sessionStorage?.removeItem(LOGGED_OUT_KEY)
    if (demoSwitcherEnabled) {
      globalThis.sessionStorage?.setItem('mehregan.demoRole', id)
      globalThis.sessionStorage?.setItem('mehregan.demoUser', userId.value)
    }
    syncProjectSelection()
  }

  const sessionError = ref('')
  function expireSession() {
    sessionReady.value = false
    authenticated.value = false
    userId.value = ''
    project.selected = ''
    project.activity.clear()
    disconnectRealtime()
    apiClient.setAccessToken(null)
    for (const query of cache.getQueryCache().findAll({ queryKey: ['mehregan'] })) query.reset()
    cache.getMutationCache().clear()
  }

  async function acceptSession(result: AuthResult, restore = false) {
    try {
      if (result.user.mustChangePassword) {
        cache.setQueryData(['mehregan', 'users'], [result.user])
      } else {
        const keys = ['projects', 'members', 'roles', 'disabledModules', 'users'] as const
        await Promise.all(
          keys.map((key) => cache.fetchQuery({ ...domainQuery(key), staleTime: 0, retry: false })),
        )
      }
      activeRole.value = result.role
      userId.value = result.userId
      sessionReady.value = !result.user.mustChangePassword
      await nextTick()
      if (
        !apiClient.getAccessToken() ||
        !users.value?.some((u) => u.id === result.userId && u.isActive !== false)
      )
        throw new Error('نشست کاربری معتبر نیست.')
      syncProjectSelection(restore ? undefined : result.projectId)
      sessionError.value = ''
      authenticated.value = true
    } catch (error) {
      expireSession()
      throw error
    }
  }

  async function restoreSession() {
    try {
      await apiClient.refresh()
      await acceptSession(await currentSession(), true)
    } catch (error) {
      expireSession()
      if (!(error instanceof ApiError && error.status === 401)) sessionError.value = (error as Error).message
    }
  }

  async function login(identity: string, password: string, remember = true) {
    const result = await loginService(identity, password, remember)
    if (isApi) {
      await acceptSession(result)
      return result
    }
    authenticated.value = true
    activeRole.value = result.role
    userId.value = result.userId
    if (demoSwitcherEnabled) {
      globalThis.sessionStorage?.removeItem('mehregan.demoRole')
      globalThis.sessionStorage?.removeItem('mehregan.demoUser')
    }
    await cache.invalidateQueries({ queryKey: ['mehregan'] })
    syncProjectSelection(result.projectId)
    return result
  }

  async function logout() {
    if (isApi) {
      disconnectRealtime()
      apiClient.setAccessToken(null)
      try {
        await logoutService()
      } catch {
        sessionError.value = 'خروج محلی انجام شد. لغو نشست در سرور تأیید نشد.'
      } finally {
        expireSession()
      }
      return
    }
    const currentId = userId.value
    authenticated.value = false
    userId.value = ''
    project.selected = ''
    await logoutService(currentId)
    await cache.invalidateQueries({ queryKey: ['mehregan'] })
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    if (!userId.value) throw new Error('نشست کاربری فعال نیست.')
    const updated = await changeUserPassword(userId.value, currentPassword, newPassword)
    if (isApi) await acceptSession(await currentSession())
    else await cache.invalidateQueries({ queryKey: ['mehregan', 'users'] })
    return updated
  }

  function reconcileSession() {
    if (!authenticated.value) return false
    const found = users.value?.find((u) => u.id === userId.value)
    if (!found || found.isActive === false) {
      authenticated.value = false
      userId.value = ''
      project.selected = ''
      if (isApi) expireSession()
      else clearPersistedSession(true)
      return false
    }
    syncProjectSelection()
    return true
  }

  watch(users, (list) => {
    if (list) reconcileSession()
  })

  const user = computed(() => users.value?.find((u) => u.id === userId.value))
  const mustChangePassword = computed(() => Boolean(authenticated.value && user.value?.mustChangePassword))
  const current = computed(() => {
    if (!authenticated.value || !user.value || user.value.isActive === false) return undefined
    const assigned =
      assignments.value.some((m) => m.userId === userId.value && m.roleIds.includes(role.value)) ||
      (accessibleProjects.value.length === 0 && user.value.roleIds.includes(role.value))
    if (!assigned) return undefined
    return roles.value?.find((r) => r.id === role.value && user.value?.roleIds.includes(r.id))
  })
  const permissions = computed(() => current.value?.permissionIds.filter((id) => can(id)) ?? [])
  const label = computed(() => current.value?.name ?? 'بدون نقش فعال')
  const actor = computed<Actor>(() => ({
    userId: userId.value,
    role: role.value,
    projectId: accessibleProjects.value.includes(project.active?.id ?? '')
      ? (project.active?.id ?? '')
      : (accessibleProjects.value[0] ?? ''),
  }))
  const landing = computed(() => landingFor(current.value, disabled.value ?? []))

  function can(permission?: string) {
    return allowed(current.value, disabled.value ?? [], permission)
  }

  function resolveSafeRedirect(raw?: unknown) {
    if (typeof raw !== 'string') return { name: landing.value }
    const trimmed = raw.trim()
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/login')) {
      return { name: landing.value }
    }
    const segment = trimmed.slice(1).split(/[/?#]/)[0]
    const page = pages.find((p) => p.path === segment)
    if (page && can(page.permission)) return trimmed
    return { name: landing.value }
  }

  return {
    authenticated,
    mustChangePassword,
    role,
    user,
    userId,
    permissions,
    can,
    label,
    roles,
    assignments,
    accessibleProjects,
    switchRole,
    restoreSession,
    expireSession,
    sessionError,
    login,
    logout,
    changePassword,
    reconcileSession,
    resolveSafeRedirect,
    actor,
    landing,
    disabled,
  }
})
