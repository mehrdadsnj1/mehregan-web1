import { useQuery, useQueryClient, useMutation } from '@tanstack/vue-query'
import type { DemoData } from './seedData'
import { read, save } from './mockDb'
export { resetDemoData } from './mockDb'
export const domainQuery = <K extends keyof DemoData>(key: K) => ({
  queryKey: ['mehregan', key] as const,
  queryFn: () => read(key),
})
export function useDomain<K extends keyof DemoData>(key: K) {
  return useQuery(domainQuery(key))
}
export function useSaveDomain<K extends keyof DemoData>(key: K) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (data: DemoData[K]) => save(key, data),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['mehregan'] }),
  })
}

export { checkConsumption, reviewVariance } from './warehouse'
import { warehouseAlerts } from './warehouse'
export function useWarehouseAlerts() {
  return useQuery({ queryKey: ['mehregan', 'warehouseAlerts'], queryFn: warehouseAlerts })
}
