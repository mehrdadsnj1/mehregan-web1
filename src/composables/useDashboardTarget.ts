import { inject, onMounted, watch, type Ref } from 'vue'
import { routeLocationKey, type LocationQuery } from 'vue-router'
import { useAuth } from '../stores/auth'

// Apply a dashboard link once, when the destination's own authorized data is ready.
// Keep normal visits, later edits, refetches and project switches independent of the URL.
export function useDashboardTarget<T>(
  data: Readonly<Ref<T | undefined>>,
  apply: (data: T, query: LocationQuery) => void,
) {
  const query = inject(routeLocationKey, null)?.query
  if (!query?.fromDashboard) return
  const auth = useAuth()
  const actor = auth.actor
  if (query.fromDashboard !== actor.projectId) return
  onMounted(() => {
    const focus = (value: T | undefined) => {
      if (
        value &&
        auth.actor.projectId === actor.projectId &&
        auth.actor.userId === actor.userId &&
        auth.actor.role === actor.role
      )
        apply(value, query)
    }
    if (data.value) focus(data.value)
    else watch(data, focus, { once: true, flush: 'post' })
  })
}
