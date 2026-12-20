<script setup lang="ts">
import { ClipboardList, LockKeyhole, NotebookPen, Send } from 'lucide-vue-next'
import MetricCard from '../ui/MetricCard.vue'
defineProps<{ values: { planned: number; locked: number; drafts: number; submitted: number } }>()
defineEmits<{ focus: [key: string] }>()
const cards = [
  { key: 'planned', label: 'فعالیت‌های برنامه‌ریزی‌شده', icon: ClipboardList, tone: 'primary' },
  { key: 'locked', label: 'قفل‌شده به دلیل انبار', icon: LockKeyhole, tone: 'danger' },
  { key: 'drafts', label: 'پیش‌نویس‌ها', icon: NotebookPen, tone: 'muted' },
  { key: 'submitted', label: 'ارسال‌شده جهت تأیید', icon: Send, tone: 'gold' },
] as const
</script>
<template>
  <div class="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4">
    <MetricCard
      v-for="c in cards"
      :key="c.key"
      :label="c.label"
      :value="values[c.key]"
      :icon="c.icon"
      :tone="c.tone"
      @click="$emit('focus', c.key)"
    />
  </div>
</template>
