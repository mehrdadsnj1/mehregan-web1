<script setup lang="ts">
import { ref, watch } from 'vue'
import { requestPasswordReset } from '../../services/adapters'
import BaseModal from '../ui/BaseModal.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'

const props = defineProps<{ identity: string }>()
const forgotOpen = defineModel<boolean>({ required: true })
const forgotIdentity = ref('')
const forgotMessage = ref('')
const forgotError = ref('')
const forgotPending = ref(false)

watch(forgotOpen, (open) => {
  if (!open) return
  forgotIdentity.value = props.identity
  forgotMessage.value = ''
  forgotError.value = ''
})

async function submitForgot() {
  forgotError.value = ''
  forgotMessage.value = ''
  forgotPending.value = true
  try {
    forgotMessage.value = await requestPasswordReset(forgotIdentity.value)
  } catch (err) {
    forgotError.value = err instanceof Error ? err.message : 'خطا در ثبت درخواست بازیابی.'
  } finally {
    forgotPending.value = false
  }
}
</script>
<template>
  <BaseModal v-model="forgotOpen" title="بازیابی رمز عبور">
    <form class="flex flex-col gap-4" novalidate @submit.prevent="submitForgot">
      <p class="text-sm text-muted">
        نام کاربری یا شماره موبایل ثبت‌شده خود را وارد کنید تا درخواست بازیابی برای مدیر سامانه ارسال شود.
      </p>
      <BaseInput
        v-model="forgotIdentity"
        label="نام کاربری یا شماره موبایل"
        dir="ltr"
        class="text-end tabular-nums"
        placeholder="09123456789"
      />
      <p
        v-if="forgotMessage"
        role="status"
        class="rounded-md border border-success/20 bg-success/10 p-3 text-xs font-medium text-success"
      >
        {{ forgotMessage }}
      </p>
      <p
        v-else-if="forgotError"
        role="alert"
        class="rounded-md border border-danger/20 bg-danger/10 p-3 text-xs font-medium text-danger"
      >
        {{ forgotError }}
      </p>
      <div class="flex justify-end gap-2">
        <BaseButton variant="ghost" @click="forgotOpen = false">بستن</BaseButton>
        <BaseButton type="submit" :disabled="forgotPending">ثبت درخواست</BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
