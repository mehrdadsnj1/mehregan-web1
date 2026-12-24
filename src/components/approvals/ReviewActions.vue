<script setup lang="ts">
import { ref } from 'vue'
import { Check, Undo2 } from 'lucide-vue-next'
import { useMutation } from '@tanstack/vue-query'
import type { DailyReport } from '../../types/dailyReport'
import { useAction } from '../../composables/useAction'
import { useAuth } from '../../stores/auth'
import type { ReviewInput } from '../../services/approvals'
import { reviewReport } from '../../services/adapters'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
const props = defineProps<{ report: DailyReport }>()
const emit = defineEmits<{ done: [] }>()
const remark = ref('')
const auth = useAuth()
const { run, error, pending } = useAction()
const mutation = useMutation({ mutationFn: (input: ReviewInput) => reviewReport(auth.actor, input) })
async function send(action: ReviewInput['action']) {
  const { id, revision, review } = props.report
  const message =
    action === 'return'
      ? 'گزارش برای اصلاح به سرپرست برگشت.'
      : review.status === 'submitted'
        ? 'گزارش برای کنترل پروژه ارسال شد.'
        : 'تأیید نهایی ثبت و برنامه به‌روز شد.'
  const result = await run(
    () => mutation.mutateAsync({ reportId: id, revision: revision ?? 0, action, remark: remark.value }),
    message,
  )
  if (result) emit('done')
}
</script>
<template>
  <div class="grid gap-3 border-t bg-card pt-4">
    <BaseInput
      v-model="remark"
      label="یادداشت یا علت برگشت گزارش"
      placeholder="برای برگشت، توضیح فارسی الزامی است"
    />
    <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
    <div class="flex flex-wrap justify-start gap-2 max-sm:grid max-sm:justify-stretch">
      <BaseButton
        :disabled="pending"
        variant="outline"
        class="border-danger! text-danger!"
        @click="send('return')"
      >
        <Undo2 :size="16" />برگشت جهت اصلاح
      </BaseButton>
      <BaseButton :disabled="pending" @click="send('approve')">
        <Check :size="16" />{{
          report.review.status === 'submitted'
            ? 'تأیید میدانی و ارسال به کنترل پروژه'
            : 'تأیید نهایی و اعمال در برنامه'
        }}
      </BaseButton>
    </div>
  </div>
</template>
