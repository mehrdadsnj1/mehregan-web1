import { hasOwn } from '../utils/browser'
import { ref, watch, computed } from 'vue'
import { useAuth } from '../stores/auth'
import { useAction } from './useAction'
import { useImageUpload } from './useImageUpload'
import { updateProfile, updatePresence } from '../services/adapters'
import { presenceLabels, type PresenceStatus } from '../types/profile'
import { useProjectPresence } from './useProjectPresence'
export function useProfile() {
  const auth = useAuth(),
    { self } = useProjectPresence()
  const { run, pending } = useAction()
  const form = ref({ fullName: '', phone: '', email: '' })
  const options = Object.entries(presenceLabels).map(([value, label]) => ({ value, label }))
  const contact = computed(() => ({
    fullName: auth.user?.fullName ?? '',
    phone: auth.user?.phone?.replace(/\d/g, (n) => Number(n).toLocaleString('fa-IR')) ?? '',
    email: auth.user?.email ?? '',
  }))
  function cancel() {
    form.value = { ...contact.value }
  }
  watch(() => JSON.stringify(contact.value), cancel, { immediate: true })
  const actor = { ...auth.actor }
  const images = useImageUpload((key, value) => updateProfile(actor, { [key]: value }))
  function save() {
    return run(() => updateProfile(auth.actor, form.value), 'تغییرات پروفایل ذخیره شد.')
  }
  function changeStatus(value?: string) {
    if (value && hasOwn(presenceLabels, value))
      return run(() => updatePresence(auth.actor, value as PresenceStatus), 'وضعیت حضور به‌روز شد.')
  }
  return { auth, self, form, options, save, cancel, changeStatus, pending, ...images }
}
