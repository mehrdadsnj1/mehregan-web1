import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAuth } from '../stores/auth'
import { useProject } from '../stores/project'
import { openDashboard } from '../services/dashboard'
import { useProjectPresence } from './useProjectPresence'

export function useDashboard() {
  const auth = useAuth()
  const project = useProject()
  const { online } = useProjectPresence()
  const enabled = computed(
    () => !!auth.actor.projectId && auth.actor.projectId === project.active?.id && auth.can('dashboard.read'),
  )
  const query = useQuery({
    queryKey: computed(() => ['mehregan', 'dashboard', auth.actor, auth.permissions] as const),
    enabled,
    queryFn: ({ queryKey }) => openDashboard(queryKey[2]),
    retry: false,
  })
  const data = computed(() =>
    enabled.value && query.data.value?.projectId === auth.actor.projectId ? query.data.value : undefined,
  )
  return { data, online, enabled, error: query.error, retry: query.refetch }
}
