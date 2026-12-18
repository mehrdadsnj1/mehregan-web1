import { ref } from 'vue'
import { defineStore } from 'pinia'
export const useUi = defineStore('ui', () => {
  const collapsed = ref(false),
    mobileOpen = ref(false),
    toast = ref('')
  let timer: ReturnType<typeof setTimeout>
  function notify(message: string) {
    toast.value = message
    clearTimeout(timer)
    timer = setTimeout(() => (toast.value = ''), 3000)
  }
  return { collapsed, mobileOpen, toast, notify }
})
