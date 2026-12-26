import { cloneData } from '../utils/browser'
import type { Actor } from '../types/rbac'
import { computed, ref } from 'vue'
import { useQuery, useQueryClient, useMutation, type QueryClient } from '@tanstack/vue-query'
import type { DemoData } from './seedData'
import { read, save, subscribe, syncTabs as syncMockTabs } from './mockDb'
import { isApi } from './config'
import { connectApiCache, readDomain } from './adapters/api/transport'
import { operationalSchedule, resourceReminders } from './adapters'
import { setupRealtime } from './realtime'

export { resetDemoData } from './mockDb'
export const syncTabs = isApi ? () => () => {} : syncMockTabs
export const sessionReady = ref(!isApi)
export const domainQuery = <K extends keyof DemoData>(key: K) => ({
  queryKey: ['mehregan', key] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => (isApi ? readDomain(key, signal) : read(key)),
})
export function useDomain<K extends keyof DemoData>(key: K) {
  return useQuery({ ...domainQuery(key), enabled: sessionReady })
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
  if (isApi) throw new Error('ثبت مستقیم داده فقط در نسخه دمو مجاز است.')
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (data: DemoData[K]) => save(key, data),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['mehregan'] }),
  })
}

export { checkConsumption, reviewVariance } from './adapters'
export function useOperationalSchedule() {
  return useQuery({ queryKey: ['mehregan', 'operationalSchedule'], queryFn: () => operationalSchedule() })
}
export function useWarehouseAlerts(actor: () => Actor) {
  return useQuery({
    queryKey: computed(() => ['mehregan', 'warehouseAlerts', actor()]),
    queryFn: () => resourceReminders(actor()),
  })
}

export function connectCache(cache: QueryClient) {
  if (isApi) {
    const stop = setupRealtime(cache)
    const detach = connectApiCache(cache)
    return () => {
      stop()
      detach()
    }
  }
  return subscribe((data, keys) => {
    for (const key of keys) cache.setQueryData(['mehregan', key], cloneData(data[key]))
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
