import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useDomain } from '../services'
import { useProject } from './project'
import type { RoleKey } from '../types/rbac'
export const useAuth = defineStore('auth', () => {
  const project = useProject()
  const { data: users } = useDomain('users')
  const { data: members } = useDomain('members')
  const { data: roles } = useDomain('roles')
  const role = ref<RoleKey>('projectManager')
  const user = computed(() =>
    users.value?.find(
      (u) =>
        u.roleIds.includes(role.value) &&
        members.value?.some(
          (m) => m.projectId === project.active?.id && m.userId === u.id && m.roleIds.includes(role.value),
        ),
    ),
  )
  const permissions = computed(() =>
    user.value ? (roles.value?.find((r) => r.id === role.value)?.permissionIds ?? []) : [],
  )
  function can(permission?: string) {
    return !permission || permissions.value.includes(permission)
  }
  return { role, user, permissions, can }
})
