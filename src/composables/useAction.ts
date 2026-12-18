import { ref } from 'vue'
import { useUi } from '../stores/ui'
export function useAction() {
  const ui = useUi(),
    pending = ref(false),
    error = ref('')
  async function run<T>(action: () => Promise<T>, message = '') {
    if (pending.value) return
    pending.value = true
    error.value = ''
    try {
      const result = await action()
      if (message) ui.notify(message)
      return result
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'درخواست انجام نشد.'
      ui.notify(error.value)
    } finally {
      pending.value = false
    }
  }
  return { pending, error, run }
}
