import { useDashboardTarget } from './useDashboardTarget'
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { openProcurement } from '../services/procurement'
import { useAuth } from '../stores/auth'
import { searchKey } from '../utils/persian'

export function useProcurement() {
  const auth = useAuth()
  const { data, error } = useQuery({
    queryKey: computed(() => ['mehregan', 'procurement', auth.actor]),
    enabled: computed(() => auth.can('procurement.read')),
    queryFn: () => openProcurement(auth.actor),
    retry: false,
  })
  const mode = ref('board'),
    stage = ref('all'),
    term = ref(''),
    selected = ref(''),
    creating = ref(false)
  const detail = computed(() => data.value?.requests.find((r) => r.id === selected.value))
  const filtered = computed(() => {
    const q = searchKey(term.value)
    return (data.value?.requests ?? []).filter(
      (r) =>
        (stage.value === 'all' || r.stage.value === stage.value || (stage.value === 'risk' && r.risk)) &&
        searchKey([r.code, r.title, r.vendor, r.task].join(' ')).includes(q),
    )
  })
  function filter(value: string) {
    stage.value = stage.value === value ? 'all' : value
    if (value !== 'risk') mode.value = 'table'
  }
  watch(
    () => auth.actor,
    () => {
      term.value = ''
      stage.value = 'all'
      selected.value = ''
      creating.value = false
    },
  )
  useDashboardTarget(data, ({ requests }, query) => {
    const row = requests.find((r) => r.id === query.request)
    if (row) selected.value = row.id
  })
  return { data, error, mode, stage, term, selected, creating, detail, filtered, filter, auth }
}
