import { computed, ref, watch } from 'vue'
import { useAuth } from '../stores/auth'
import { pages } from '../router/pages'
import { allowed, columns } from '../services/permissions'
import { createRole, saveRole, deleteRole } from '../services/adapters'
import type { Role, RoleId } from '../types/rbac'
import { useAction } from './useAction'

export function useRbac() {
  const auth = useAuth()
  const { run, pending, error } = useAction()
  const selected = ref<RoleId>('systemAdmin')
  const draft = ref<Role>()
  const current = computed(() => auth.roles?.find((r) => r.id === selected.value))
  watch(
    current,
    (value) => {
      if (!value) {
        selected.value = 'systemAdmin'
        return
      }
      draft.value = { ...value, permissionIds: [...value.permissionIds] }
    },
    { immediate: true },
  )
  const choices = computed(() =>
    pages
      .filter((p) => allowed(draft.value, auth.disabled ?? [], p.permission))
      .map((p) => ({ value: p.path, label: p.title })),
  )
  watch(choices, (list) => {
    if (draft.value && !list.some((p) => p.value === draft.value!.landing)) draft.value.landing = 'profile'
  })
  type Column = (typeof columns)[number]
  function checked(id: string, col: Column) {
    return col.actions.some((a) => draft.value?.permissionIds.includes(id + '.' + a))
  }
  function toggle(id: string, col: Column, on: boolean) {
    if (!draft.value || id === 'settings') return
    const grants = new Set(draft.value.permissionIds)
    for (const action of col.actions) {
      if (on) grants.add(id + '.' + action)
      else grants.delete(id + '.' + action)
    }
    if (on) grants.add(id + '.read')
    if (!on && col.actions[0] === 'read') for (const p of grants) if (p.startsWith(id + '.')) grants.delete(p)
    draft.value.permissionIds = [...grants]
  }
  function save() {
    return run(() => saveRole(auth.actor, draft.value!), 'سطوح دسترسی ذخیره شد.')
  }
  function create(name: string) {
    return run(async () => {
      const role = await createRole(auth.actor, name)
      selected.value = role.id
      return role
    }, 'نقش جدید ایجاد شد.')
  }
  function remove() {
    return run(async () => {
      await deleteRole(auth.actor, selected.value)
      selected.value = 'systemAdmin'
    }, 'نقش حذف شد.')
  }
  return { auth, current, draft, selected, choices, checked, toggle, save, create, remove, error, pending }
}
