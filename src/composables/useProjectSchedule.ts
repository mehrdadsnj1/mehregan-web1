import { computed, type Ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { uuid } from '../utils/crypto'
import { buildSchedule } from '../services/schedule'
import type { openSetup } from '../services/projects'
import { publishProject } from '../services/adapters'
import { useAuth } from '../stores/auth'

export function projectError(error: unknown) {
  const message = (error as Error).message
  if (message === 'Dependency cycle') return 'در ترتیب اجرای فعالیت‌ها چرخه وجود دارد.'
  return /[آ-ی]/.test(message) ? message : 'تنظیمات، ظرفیت اکیپ‌ها و تاریخ‌های برنامه را بررسی کنید.'
}
export function useProjectSchedule(session: Ref<ReturnType<typeof openSetup>>) {
  const auth = useAuth(),
    cache = useQueryClient()
  const preview = computed(() => {
    try {
      return { plan: buildSchedule(session.value.draft, session.value.context), error: '' }
    } catch (error) {
      return { plan: undefined, error: projectError(error) }
    }
  })
  const { mutateAsync, isPending: busy } = useMutation({
    mutationFn: () => {
      const { draft, create, version } = session.value
      return publishProject(auth.actor, JSON.parse(JSON.stringify(draft)), create, version, uuid())
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['mehregan'] }),
  })
  return { preview, busy, mutateAsync }
}
