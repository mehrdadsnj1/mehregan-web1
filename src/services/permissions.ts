import { hasOwn } from '../utils/browser'
import { roleLabels, type Permission, type Role, type RoleId, type RoleKey } from '../types/rbac'

export const modules = [
  { id: 'dashboard', name: 'داشبورد مدیریت پروژه' },
  { id: 'wbs', name: 'ساختار شکست مادر و راندمان‌ها' },
  { id: 'projects', name: 'تعریف پروژه‌ها' },
  { id: 'gantt', name: 'گانت و بهینه‌ساز مسیر بحرانی' },
  { id: 'dailyReports', name: 'عملیات کارگاه و گزارش روزانه' },
  { id: 'reviews', name: 'تأیید و پایش مغایرت' },
  { id: 'warehouse', name: 'انبار و کنترل موجودی' },
  { id: 'procurement', name: 'بازرگانی و تدارکات' },
  { id: 'statements', name: 'صورت‌وضعیت و امور پیمانکاران' },
  { id: 'settings', name: 'تنظیمات و پشتیبان‌گیری سامانه' },
] as const
export const columns = [
  { label: 'مشاهده', actions: ['read'] },
  { label: 'ثبت و ویرایش', actions: ['create', 'update'] },
  { label: 'تأیید مرحله‌ای', actions: ['approve'] },
  { label: 'حذف / بازگشت', actions: ['delete'] },
] as const
export function permissionCatalog(): Permission[] {
  const list: Permission[] = []
  for (const { id: domain } of modules)
    for (const { actions } of columns)
      for (const action of actions) list.push({ id: domain + '.' + action, domain, action })
  for (const domain of ['rbac', 'users', 'backup'] as const) {
    for (const action of ['read', domain === 'backup' ? 'restore' : 'update'] as const)
      list.push({ id: domain + '.' + action, domain, action })
  }
  return list
}
export function builtIn(id: RoleId): id is RoleKey {
  return hasOwn(roleLabels, id)
}
export function protectedPermission(permission: string) {
  return /^(settings|rbac|users|backup)\./.test(permission)
}
export function normalizeRole(role: Role): Role {
  const grants = new Set(role.permissionIds)
  if (grants.has('wbs.write')) {
    grants.add('wbs.create')
    grants.add('wbs.update')
  }
  const permissions = permissionCatalog().filter(({ id }) =>
    protectedPermission(id) ? role.id === 'systemAdmin' : grants.has(id),
  )
  return {
    ...role,
    name: builtIn(role.id) ? roleLabels[role.id] : role.name.trim(),
    permissionIds: permissions.map((p) => p.id),
  }
}
export function allowed(role: Role | undefined, disabled: string[], permission?: string): boolean {
  if (!permission) return true
  if (!role) return false
  if (permission === 'wbs.write')
    return allowed(role, disabled, 'wbs.create') && allowed(role, disabled, 'wbs.update')
  if (protectedPermission(permission)) return role.id === 'systemAdmin'
  return !disabled.includes(permission.split('.')[0]!) && role.permissionIds.includes(permission)
}
