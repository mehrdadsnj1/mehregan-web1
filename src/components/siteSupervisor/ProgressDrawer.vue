<script setup lang="ts">
import type { DailyReport, DailyTaskLog } from '../../types/dailyReport'
import type { DailyWorkspace } from '../../services/dailyReports'
import BaseDrawer from '../ui/BaseDrawer.vue'
import ProgressForm from './ProgressForm.vue'
const props = defineProps<{
  data: DailyWorkspace
  draft: DailyReport
  log: DailyTaskLog
  canSend: boolean
  pending: boolean
  error: string
}>()
const emit = defineEmits<{ save: [draft: DailyReport, submit: boolean]; close: [] }>()
</script>
<template>
  <BaseDrawer :model-value="true" title="ثبت پیشرفت روزانه" @update:model-value="emit('close')">
    <ProgressForm v-bind="props" @save="(draft, send) => emit('save', draft, send)" />
  </BaseDrawer>
</template>
