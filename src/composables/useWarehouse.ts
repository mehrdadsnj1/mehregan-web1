import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { openWarehouse, type StockAlert } from '../services/warehouse'
import { useAuth } from '../stores/auth'
import { searchKey } from '../utils/persian'

export function useWarehouse() {
  const auth = useAuth()
  const { data, error } = useQuery({
    queryKey: computed(() => ['mehregan', 'warehouse', auth.actor]),
    enabled: computed(() => auth.can('warehouse.read')),
    queryFn: () => openWarehouse(auth.actor),
    retry: false,
  })
  const panel = ref(''),
    itemId = ref(''),
    alert = ref<StockAlert>()
  const category = ref('all'),
    term = ref(''),
    alertTab = ref('schedule')
  const canWrite = computed(() => auth.can('warehouse.update'))
  const canRequest = computed(() => auth.can('procurement.read') && auth.can('procurement.create'))
  const inventory = computed(() => {
    const q = searchKey(term.value)
    const shortages = new Set(data.value?.shortages.map((r) => r.itemId))
    return (data.value?.items ?? [])
      .map((item) => {
        const low = item.onHand <= item.reorderThreshold,
          shortage = shortages.has(item.id)
        const status = item.onHand <= 0 ? 'ناموجود' : low ? 'رو به اتمام' : shortage ? 'کسری برنامه' : 'موجود'
        const tone = item.onHand <= 0 ? 'danger' : low || shortage ? 'warning' : 'success'
        return { ...item, status, tone, attention: low || shortage } as const
      })
      .filter(
        (i) =>
          (category.value === 'all' ||
            category.value === i.kind ||
            (category.value === 'low' && i.attention)) &&
          searchKey(i.name + ' ' + i.unit).includes(q),
      )
  })
  function show(name: string, id = '', source?: StockAlert) {
    itemId.value = id
    alert.value = source
    panel.value = name
  }
  function focus(target: string) {
    if (target === 'schedule' || target === 'stock') alertTab.value = target
    document
      .getElementById(target === 'ledger' ? 'ledger' : 'alerts')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  watch(
    () => auth.actor,
    () => {
      show('')
      term.value = ''
      category.value = 'all'
      alertTab.value = 'schedule'
    },
  )
  return {
    data,
    error,
    inventory,
    term,
    category,
    panel,
    itemId,
    alert,
    alertTab,
    canWrite,
    canRequest,
    show,
    focus,
  }
}
export type InventoryRows = ReturnType<typeof useWarehouse>['inventory']['value']
