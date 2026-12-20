<script setup lang="ts">
import { ref, watch } from 'vue'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Send } from 'lucide-vue-next'
import { anchor } from '../../engines/projectWizard'
import { stages } from '../../engines/dailyReportRules'
import type { DailyReport } from '../../types/dailyReport'
import type { JalaliDate } from '../../types/project'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{
  report: DailyReport
  today: JalaliDate
  canEdit: boolean
  canSend: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ date: [date: JalaliDate]; extra: []; submit: [] }>()
const text = ref(''),
  invalid = ref(false)
watch(
  () => props.report.date,
  (d) => {
    text.value = fa(d)
    invalid.value = false
  },
  { immediate: true },
)
function select(d: string, offset = 0) {
  try {
    const date = anchor(d.trim()).offset(offset)
    text.value = fa(date)
    invalid.value = false
    emit('date', date)
  } catch {
    invalid.value = true
  }
}
</script>
<template>
  <header
    class="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 xl:sticky xl:top-[68px] xl:z-10"
  >
    <div class="grid gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-base font-bold">{{ fa(report.projectName) }}</h2>
        <StatusBadge v-if="report.id" :variant="stages[report.review.status].tone">{{
          stages[report.review.status].label
        }}</StatusBadge>
        <StatusBadge v-if="!canEdit">فقط مشاهده</StatusBadge>
      </div>
      <div class="flex flex-wrap items-center gap-1">
        <CalendarDays :size="16" class="text-primary" /><span class="text-xs">{{ report.dayOfWeek }}</span>
        <BaseButton variant="ghost" class="px-1!" aria-label="روز قبل" @click="select(report.date, -1)"
          ><ChevronRight :size="17"
        /></BaseButton>
        <BaseInput
          v-model="text"
          aria-label="تاریخ کاری شمسی"
          dir="ltr"
          class="max-w-26 px-1 text-center"
          @change="select(text)"
          @keydown.enter.prevent="select(text)"
        />
        <BaseButton variant="ghost" class="px-1!" aria-label="روز بعد" @click="select(report.date, 1)"
          ><ChevronLeft :size="17"
        /></BaseButton>
        <BaseButton variant="ghost" class="px-1! text-xs!" @click="select(today)">امروز</BaseButton>
      </div>
      <p v-if="invalid" role="alert" class="text-danger">تاریخ شمسی مانند ۱۴۰۵/۱/۲۶ وارد کنید.</p>
    </div>
    <div v-if="canEdit" class="grid gap-2 max-sm:w-full sm:flex sm:flex-wrap">
      <BaseButton variant="outline" @click="emit('extra')"
        ><Plus :size="17" />ثبت فعالیت مازاد (خارج از برنامه)</BaseButton
      >
      <BaseButton v-if="canSend" :disabled="disabled || invalid" @click="emit('submit')"
        ><Send :size="16" />ارسال جهت تأیید مدیر اجرایی</BaseButton
      >
    </div>
  </header>
</template>
