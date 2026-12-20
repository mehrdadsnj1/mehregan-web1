import { useMutation } from '@tanstack/vue-query'
import type { Ref } from 'vue'
import { useAction } from './useAction'
import { useAuth } from '../stores/auth'
import type { Actor } from '../types/rbac'

export function useSupplyAction(open: Ref<boolean>) {
  const auth = useAuth()
  const { pending, error, run } = useAction()
  const mutation = useMutation({
    mutationFn: async (action: (actor: Actor) => unknown) => action(auth.actor),
  })
  function submit(action: (actor: Actor) => unknown, message: string) {
    return run(async () => {
      await mutation.mutateAsync(action)
      open.value = false
    }, message)
  }
  return { pending, error, submit, auth }
}
