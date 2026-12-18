import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useDomain } from '../services'
import { useProject } from './project'
import { allowed } from '../services/permissions'
import { landingFor } from '../services/access'
import type { Actor, RoleId } from '../types/rbac'
export const useAuth = defineStore('auth', () => {
  const project = useProject()
  const { data: users } = useDomain('users')
  const { data: members } = useDomain('members')
  const { data: roles } = useDomain('roles')
  const { data: disabled } = useDomain('disabledModules')
  const sessionRole = import.meta.env.DEV && globalThis.sessionStorage?.getItem('mehregan.demoRole')
  const activeRole = ref<RoleId>((sessionRole || 'projectManager') as RoleId)
  const role = computed({ get: () => activeRole.value, set: (id: RoleId) => switchRole(id) })
  const userId = ref(
    (sessionRole && globalThis.sessionStorage?.getItem('mehregan.demoUser')) || 'projectManager',
  )
  const accessibleProjects = computed(
    () =>
      members.value
        ?.filter((m) => m.userId === userId.value && m.roleIds.includes(role.value))
        .map((m) => m.projectId) ?? [],
  )
  const assignments = computed(() => members.value?.filter((m) => m.projectId === project.active?.id) ?? [])
  function switchRole(id: RoleId, preferred?: string) {
    const candidates = assignments.value.filter((m) => m.roleIds.includes(id))
    activeRole.value = id
    userId.value =
      candidates.find((m) => m.userId === (preferred ?? id))?.userId ?? candidates[0]?.userId ?? ''
    if (import.meta.env.DEV) {
      globalThis.sessionStorage?.setItem('mehregan.demoRole', id)
      globalThis.sessionStorage?.setItem('mehregan.demoUser', userId.value)
    }
  }

  const user = computed(() => users.value?.find((u) => u.id === userId.value))
  const current = computed(() =>
    roles.value?.find(
      (r) =>
        r.id === role.value &&
        user.value?.roleIds.includes(r.id) &&
        assignments.value.some((m) => m.userId === userId.value && m.roleIds.includes(r.id)),
    ),
  )
  const permissions = computed(() => current.value?.permissionIds.filter((id) => can(id)) ?? [])
  const label = computed(() => current.value?.name ?? 'بدون نقش فعال')
  const actor = computed<Actor>(() => ({
    userId: userId.value,
    role: role.value,
    projectId: project.active?.id ?? '',
  }))
  const landing = computed(() => landingFor(current.value, disabled.value ?? []))
  function can(permission?: string) {
    return allowed(current.value, disabled.value ?? [], permission)
  }
  return {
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
    actor,
    landing,
    disabled,
  }
})
