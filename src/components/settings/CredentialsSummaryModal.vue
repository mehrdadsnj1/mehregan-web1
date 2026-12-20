<script setup lang="ts">
import { ref, watch } from 'vue'
import { Check, Copy, KeyRound } from 'lucide-vue-next'
import BaseModal from '../ui/BaseModal.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import { copyToClipboard } from '../../utils/password'
import type { CredentialsHandoff } from '../../services/access'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ credentials: CredentialsHandoff | null }>()
const copied = ref(false)
const copyError = ref('')

watch(open, () => {
  copied.value = false
  copyError.value = ''
})

async function copyAll() {
  if (!props.credentials) return
  copyError.value = ''
  const text = [
    `سامانه کنترل پروژه مهرگان`,
    `کاربر: ${props.credentials.fullName}`,
    `نام کاربری: ${props.credentials.username}`,
    `رمز عبور اولیه: ${props.credentials.password}`,
  ].join('\n')
  const ok = await copyToClipboard(text)
  if (ok) copied.value = true
  else copyError.value = 'کپی خودکار در این مرورگر در دسترس نیست؛ لطفاً متن را دستی کپی کنید.'
}
</script>

<template>
  <BaseModal v-model="open" title="اطلاعات ورود کاربر">
    <div v-if="credentials" class="flex flex-col gap-4 text-sm">
      <div class="flex items-start gap-2 rounded-md border border-success/20 bg-success/10 p-3 text-success">
        <KeyRound :size="18" class="mt-0.5 shrink-0" />
        <p class="text-xs leading-relaxed">
          این اطلاعات فقط یک بار نمایش داده می‌شود. پیش از بستن پنجره، آن را کپی کرده و در اختیار کاربر قرار
          دهید.
        </p>
      </div>

      <dl class="grid gap-2 rounded-lg border bg-canvas p-4">
        <div class="flex items-center justify-between gap-2">
          <dt class="text-xs text-muted">نام کاربر</dt>
          <dd class="font-bold">{{ credentials.fullName }}</dd>
        </div>
        <div class="flex items-center justify-between gap-2 border-t pt-2">
          <dt class="text-xs text-muted">نام کاربری</dt>
          <dd dir="ltr" class="font-mono text-sm font-medium">{{ credentials.username }}</dd>
        </div>
        <div class="flex items-center justify-between gap-2 border-t pt-2">
          <dt class="text-xs text-muted">رمز عبور اولیه</dt>
          <dd dir="ltr" class="font-mono text-sm font-bold text-primary">{{ credentials.password }}</dd>
        </div>
        <div v-if="credentials.mustChangePassword" class="border-t pt-2">
          <StatusBadge variant="warning">الزام به تغییر رمز عبور در اولین ورود</StatusBadge>
        </div>
      </dl>

      <p v-if="copyError" class="text-xs text-danger">{{ copyError }}</p>

      <div class="flex flex-wrap items-center justify-end gap-2">
        <BaseButton variant="outline" @click="copyAll">
          <Check v-if="copied" :size="16" />
          <Copy v-else :size="16" />
          <span>{{ copied ? 'کپی شد' : 'کپی اطلاعات ورود' }}</span>
        </BaseButton>
        <BaseButton @click="open = false">بستن</BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
