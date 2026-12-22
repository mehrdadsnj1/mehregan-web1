import type { Actor } from '../types/rbac'
import { computed } from 'vue'
import { useQuery, useQueryClient, useMutation, type QueryClient } from '@tanstack/vue-query'
import type { DemoData } from './seedData'
import { read, save, subscribe } from './mockDb'
export { resetDemoData, syncTabs } from './mockDb'
export const domainQuery = <K extends keyof DemoData>(key: K) => ({
  queryKey: ['mehregan', key] as const,
  queryFn: () => read(key),
})
export function useDomain<K extends keyof DemoData>(key: K) {
  return useQuery(domainQuery(key))
}
type EditableDomain = Exclude<
  keyof DemoData,
  | 'roles'
  | 'permissions'
  | 'members'
  | 'users'
  | 'presence'
  | 'disabledModules'
  | 'wbs'
  | 'links'
  | 'projects'
  | 'tasks'
  | 'schedule'
  | 'dependencies'
  | 'items'
  | 'purchases'
  | 'transactions'
  | 'reports'
  | 'workOrders'
  | 'statements'
  | 'statementDeductions'
  | 'varianceDecisions'
>
export function useSaveDomain<K extends EditableDomain>(key: K) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (data: DemoData[K]) => save(key, data),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['mehregan'] }),
  })
}

export { checkConsumption, reviewVariance } from './warehouse'
import { operationalSchedule } from './schedule'
export function useOperationalSchedule() {
  return useQuery({ queryKey: ['mehregan', 'operationalSchedule'], queryFn: () => operationalSchedule() })
}
import { resourceReminders } from './warehouse'
export function useWarehouseAlerts(actor: () => Actor) {
  return useQuery({
    queryKey: computed(() => ['mehregan', 'warehouseAlerts', actor()]),
    queryFn: () => resourceReminders(actor()),
  })
}

export function connectCache(cache: QueryClient) {
  return subscribe((data, keys) => {
    for (const key of keys) cache.setQueryData(['mehregan', key], structuredClone(data[key]))
    if (
      keys.some((key) =>
        [
          'tasks',
          'reports',
          'schedule',
          'projects',
          'dependencies',
          'wbs',
          'roles',
          'members',
          'disabledModules',
          'users',
        ].includes(key),
      )
    ) {
      void cache.invalidateQueries({ queryKey: ['mehregan', 'gantt'] })
      void cache.invalidateQueries({ queryKey: ['mehregan', 'operationalSchedule'] })
    }
    if (keys.some((key) => key !== 'presence')) {
      for (const key of [
        'dashboard',
        'warehouseAlerts',
        'warehouse',
        'procurement',
        'dailyReports',
        'reviews',
        'variance',
        'statements',
      ])
        void cache.invalidateQueries({ queryKey: ['mehregan', key] })
    }
  })
}
