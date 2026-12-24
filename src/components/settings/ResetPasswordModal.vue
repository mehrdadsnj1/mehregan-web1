<script setup lang="ts">
import { ref, watch } from 'vue'
import { Eye, EyeOff, RefreshCw } from 'lucide-vue-next'
import BaseModal from '../ui/BaseModal.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import { useAuth } from '../../stores/auth'
import { useAction } from '../../composables/useAction'
import type { CredentialsHandoff } from '../../services/access'
import { resetUserPassword } from '../../services/adapters'
import { generateSecurePassword } from '../../utils/password'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ userId: string; fullName: string }>()
const emit = defineEmits<{ done: [CredentialsHandoff] }>()

const auth = useAuth()
const { run, error, pending } = useAction()
const password = ref('')
const showPassword = ref(true)
const mustChange = ref(true)

watch(open, (isOpen) => {
  if (!isOpen) return
  password.value = generateSecurePassword()
  showPassword.value = true
  mustChange.value = true
  error.value = ''
})

function regenerate() {
  password.value = generateSecurePassword()
}

function submit() {
  return run(async () => {
    const summary = await resetUserPassword(auth.actor, props.userId, password.value, mustChange.value)
    open.value = false
    emit('done', summary)
  }, 'رمز عبور کاربر بازنشانی شد.')
}
</script>

<template>
  <BaseModal v-model="open" :title="'بازنشانی رمز عبور — ' + fullName">
    <form class="flex flex-col gap-4 text-sm" novalidate @submit.prevent="submit">
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="reset-user-password" class="font-medium">رمز عبور جدید</label>
          <button
            type="button"
            class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            @click="regenerate"
          >
            <RefreshCw :size="13" />تولید رمز امن
          </button>
        </div>
        <div class="relative">
          <input
            id="reset-user-password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            dir="ltr"
            class="w-full rounded border bg-canvas py-2 pe-3 ps-10 text-end font-mono text-sm"
          />
          <button
            type="button"
            aria-label="نمایش یا مخفی کردن رمز عبور"
            class="absolute inset-y-0 start-1.5 flex items-center px-1.5 text-muted hover:text-ink"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" :size="16" />
            <Eye v-else :size="16" />
          </button>
        </div>
      </div>

      <label class="flex items-center justify-between gap-3 rounded-md border bg-canvas px-3 py-2.5 text-xs">
        <span>الزام به تغییر رمز عبور در اولین ورود</span>
        <BaseToggle v-model="mustChange" aria-label="الزام به تغییر رمز عبور در اولین ورود" />
      </label>

      <p v-if="error" class="text-xs text-danger">{{ error }}</p>

      <div class="flex justify-end gap-2">
        <BaseButton variant="ghost" @click="open = false">انصراف</BaseButton>
        <BaseButton type="submit" :disabled="pending">ذخیره رمز جدید</BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
