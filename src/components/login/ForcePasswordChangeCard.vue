<script setup lang="ts">
import { ref, watch } from 'vue'
import { AlertCircle, Eye, EyeOff, KeyRound, LogOut } from 'lucide-vue-next'
import BaseButton from '../ui/BaseButton.vue'
import { useAuth } from '../../stores/auth'

const props = defineProps<{ initialCurrentPassword?: string }>()
const emit = defineEmits<{ completed: []; cancelled: [] }>()

const auth = useAuth()
const currentPassword = ref(props.initialCurrentPassword ?? '')
watch(
  () => props.initialCurrentPassword,
  (val) => {
    if (val && !currentPassword.value) currentPassword.value = val
  },
)
const nextPassword = ref('')
const confirmPassword = ref('')
const showNext = ref(false)
const pending = ref(false)
const error = ref('')

async function submit() {
  error.value = ''
  if (nextPassword.value.trim().length < 6) {
    error.value = 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.'
    return
  }
  if (nextPassword.value !== confirmPassword.value) {
    error.value = 'رمز عبور جدید و تکرار آن مطابقت ندارند.'
    return
  }
  pending.value = true
  try {
    await auth.changePassword(currentPassword.value, nextPassword.value)
    emit('completed')
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'خطا در تغییر رمز عبور.'
  } finally {
    pending.value = false
  }
}

async function cancel() {
  await auth.logout()
  emit('cancelled')
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-col gap-1">
      <div class="flex items-center gap-2 text-warning">
        <KeyRound :size="18" aria-hidden="true" />
        <span class="text-xs font-medium">تغییر رمز عبور اجباری</span>
      </div>
      <h1 class="text-xl font-bold text-ink">تعیین رمز عبور جدید</h1>
      <p class="text-sm text-muted">
        {{ auth.user?.fullName }} عزیز، برای تکمیل ورود لازم است رمز عبور اولیه خود را تغییر دهید.
      </p>
    </div>

    <div
      v-if="error"
      role="alert"
      class="flex items-center gap-2 rounded-md border border-danger/20 bg-danger/10 p-3 text-xs font-medium text-danger"
    >
      <AlertCircle :size="16" class="shrink-0" aria-hidden="true" />
      <span>{{ error }}</span>
    </div>

    <form class="flex flex-col gap-3.5" novalidate @submit.prevent="submit">
      <div class="flex flex-col gap-1">
        <label for="force-current-password" class="text-xs font-medium text-ink">رمز عبور فعلی</label>
        <input
          id="force-current-password"
          v-model="currentPassword"
          type="password"
          dir="ltr"
          autocomplete="current-password"
          class="w-full rounded-md border border-border bg-canvas px-3 py-2 text-end text-sm text-ink focus:border-primary focus:outline-none"
        />
      </div>

      <div class="flex flex-col gap-1">
        <label for="force-new-password" class="text-xs font-medium text-ink">رمز عبور جدید (حداقل ۶ کاراکتر)</label>
        <div class="relative">
          <input
            id="force-new-password"
            v-model="nextPassword"
            :type="showNext ? 'text' : 'password'"
            dir="ltr"
            autocomplete="new-password"
            class="w-full rounded-md border border-border bg-canvas py-2 pe-3 ps-10 text-end text-sm text-ink focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            aria-label="نمایش یا مخفی کردن رمز عبور جدید"
            class="absolute inset-y-0 end-1.5 flex items-center px-1.5 text-muted hover:text-ink"
            @click="showNext = !showNext"
          >
            <EyeOff v-if="showNext" :size="16" />
            <Eye v-else :size="16" />
          </button>
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <label for="force-confirm-password" class="text-xs font-medium text-ink">تکرار رمز عبور جدید</label>
        <input
          id="force-confirm-password"
          v-model="confirmPassword"
          :type="showNext ? 'text' : 'password'"
          dir="ltr"
          autocomplete="new-password"
          class="w-full rounded-md border border-border bg-canvas px-3 py-2 text-end text-sm text-ink focus:border-primary focus:outline-none"
        />
      </div>

      <BaseButton type="submit" :disabled="pending" class="mt-1 min-h-10 w-full">
        <span>{{ pending ? 'در حال ذخیره...' : 'ذخیره رمز و ورود به سامانه' }}</span>
      </BaseButton>
      <BaseButton variant="ghost" class="w-full" @click="cancel">
        <LogOut :size="15" />
        <span>خروج و ورود با حساب دیگر</span>
      </BaseButton>
    </form>
  </div>
</template>
