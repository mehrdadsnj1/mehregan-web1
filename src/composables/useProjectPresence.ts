import { useRoute } from 'vue-router'
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useAuth } from '../stores/auth'
import { useProject } from '../stores/project'
import { useDomain } from '../services'
import { directory, connectActivity as connectMockActivity } from '../services/profile'
import { connectApiActivity, type ActivityConnection } from '../services/realtime'
import { isApi } from '../services/config'
const connectActivity = isApi ? connectApiActivity : connectMockActivity
export function useProjectPresence() {
  const auth = useAuth(),
    project = useProject()
  const { data: users } = useDomain('users'),
    { data: presence } = useDomain('presence')
  const people = computed(() =>
    directory(
      project.active?.id ?? '',
      users.value ?? [],
      auth.assignments,
      auth.roles ?? [],
      presence.value ?? [],
    ).map((row) => {
      const activity = project.activity.get(row.user.id)
      return activity && row.status === 'online' ? { ...row, activity } : row
    }),
  )
  const self = computed(() => people.value.find((p) => p.user.id === auth.userId))
  const online = computed(() => people.value.filter((p) => p.status !== 'offline'))
  return { people, self, online }
}

export function useLiveActivity() {
  const project = useProject(),
    route = useRoute(),
    { self } = useProjectPresence()
  let active: { projectId: string; user: string; stop: ActivityConnection } | undefined

  function disconnect() {
    active?.stop()
    active = undefined
  }

  onMounted(() => {
    watch(
      [
        () => project.active?.id,
        () => (self.value?.status === 'online' ? self.value.user.id : ''),
        () => route.meta.title,
      ],
      ([id, user, title]) => {
        const name = String(title ?? '')
        if (!id) {
          disconnect()
          project.activity.clear()
          return
        }
        if (active && active.projectId === id && active.stop.update) {
          if (active.user && active.user !== user) project.activity.delete(active.user)
          if (user) project.activity.set(user, name)
          active.user = user
          active.stop.update(user, name)
          return
        }
        disconnect()
        project.activity.clear()
        if (user) project.activity.set(user, name)
        const stop = connectActivity(id, user, name, (uid, label) => {
          if (uid === (active?.user ?? user)) return
          if (label) project.activity.set(uid, label)
          else project.activity.delete(uid)
        })
        if (stop) active = { projectId: id, user, stop }
      },
      { immediate: true },
    )
  })
  onUnmounted(disconnect)
}
