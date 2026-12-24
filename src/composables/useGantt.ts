import { useDashboardTarget } from './useDashboardTarget'
import { computed, ref, shallowRef, watch } from 'vue'
import { useQuery, useQueryClient, useMutation } from '@tanstack/vue-query'
import { useAuth } from '../stores/auth'
import type { previewOptimization } from '../services/schedule'
import { openGantt, saveGantt, publishSchedule } from '../services/adapters'
import { useAction } from './useAction'
import { activityList, visibleRows, type GanttFilters } from '../engines/ganttLayout'
import type { GanttChange } from '../engines/gantt'

function emptyFilters(): GanttFilters {
  return { floor: '', specialty: '', critical: false, query: '' }
}
export function useGantt() {
  const auth = useAuth()
  const cache = useQueryClient()
  const { run, error, pending } = useAction()
  const key = computed(() => ['mehregan', 'gantt', auth.actor])
  const { data: session, error: loadError } = useQuery({
    queryKey: key,
    queryFn: () => openGantt(auth.actor),
    enabled: computed(() => auth.can('gantt.read')),
    retry: false,
  })
  const filters = ref(emptyFilters())
  const collapsed = ref(new Set<string>())
  const zoom = ref('week'),
    compare = ref(true)
  const optimizing = ref(false),
    publishing = ref(false)
  const selected = ref('')
  const preview = shallowRef<ReturnType<typeof previewOptimization>>()
  const plan = computed(() => preview.value?.plan ?? session.value?.plan)
  const savedList = computed(() => {
    const s = session.value
    return s ? activityList(s.project, s.plan, s.wbs, new Set()) : []
  })
  const list = computed(() => {
    if (!preview.value) return savedList.value
    const s = session.value
    if (!s || !plan.value) return []
    const changes = new Set(preview.value?.adjustments.map((a) => a.taskId))
    return activityList(s.project, plan.value, s.wbs, changes)
  })
  const rows = computed(() =>
    session.value ? visibleRows(session.value.project, list.value, filters.value, collapsed.value) : [],
  )
  const item = computed(() => list.value.find((a) => a.id === selected.value))
  function toggleGroup(id: string) {
    if (collapsed.value.has(id)) collapsed.value.delete(id)
    else collapsed.value.add(id)
  }
  function select(id: string) {
    error.value = ''
    selected.value = id
  }
  function closePanel() {
    preview.value = undefined
    optimizing.value = false
  }
  function closeAll() {
    selected.value = ''
    publishing.value = false
    closePanel()
  }
  watch(
    () => auth.actor.projectId,
    () => {
      filters.value = emptyFilters()
      collapsed.value.clear()
      compare.value = true
    },
  )
  watch(
    [() => session.value?.version, () => auth.role, () => auth.userId, () => auth.can('gantt.update')],
    closeAll,
    { flush: 'sync' },
  )
  useDashboardTarget(session, ({ plan }, query) => {
    const task = plan.tasks.find((t) => t.id === query.task)
    if (task) select(task.id)
    else if (typeof query.floor === 'string' && plan.tasks.some((t) => t.location.floorId === query.floor))
      filters.value.floor = query.floor
  })
  const save = useMutation({
    mutationFn: async (change: GanttChange | 'publish') => {
      const version = session.value!.version
      if (change === 'publish') await publishSchedule(auth.actor, version)
      else await saveGantt(auth.actor, version, change)
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['mehregan', 'gantt'] }),
  })
  function commit(change: GanttChange | 'publish') {
    return run(
      async () => {
        await save.mutateAsync(change)
        closeAll()
      },
      change === 'publish' ? 'برنامه زمان‌بندی ابلاغ شد.' : 'برنامه زمان‌بندی به‌روزرسانی شد.',
    )
  }
  return {
    auth,
    session,
    loadError,
    plan,
    filters,
    zoom,
    compare,
    rows,
    list,
    savedList,
    toggleGroup,
    select,
    item,
    selected,
    optimizing,
    publishing,
    preview,
    closePanel,
    commit,
    error,
    pending,
  }
}
