import type { DemoData } from '../services/seedData'
export const slices = {
  wbs: { label: 'ساختار شکست مادر و راندمان‌ها', keys: ['wbs', 'links'] },
  projects: { label: 'پروژه‌ها و گانت‌چارت', keys: ['projects', 'tasks', 'schedule', 'dependencies'] },
  reports: { label: 'گزارش‌های روزانه و تصاویر', keys: ['reports', 'workOrders'] },
  warehouse: { label: 'اسناد انبار، تدارکات و مغایرت‌ها', keys: ['items', 'transactions', 'purchases', 'varianceDecisions'] },
  statements: { label: 'صورت‌وضعیت‌ها', keys: ['statements', 'statementDeductions', 'contractors', 'rates'] },
  users: {
    label: 'کاربران و سطوح دسترسی',
    keys: ['users', 'roles', 'members', 'presence', 'permissions', 'disabledModules'],
  },
} as const satisfies Record<string, { label: string; keys: readonly (keyof DemoData)[] }>
export type Slice = keyof typeof slices
export const allSlices = Object.keys(slices) as Slice[]
export interface Snapshot {
  version: 1
  setupVersion?: number
  id: string
  createdAt: string
  createdBy: string
  domains: Slice[]
  data: Partial<DemoData>
}
