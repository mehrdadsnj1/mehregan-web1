<script setup lang="ts">
import { ClipboardList, ChevronLeft } from 'lucide-vue-next'
import type { ReportRow } from '../../composables/useApprovalsVariance'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
defineProps<{ rows: ReportRow[]; selected: string }>()
defineEmits<{ select: [id: string] }>()
</script>
<template>
  <BaseCard class="[&>div]:grid [&>div]:gap-3 [&>div]:p-3!">
    <template #header>
      <span class="flex items-center gap-2"
        ><ClipboardList :size="18" class="text-primary" />صف گزارش‌های روزانه</span
      >
      <StatusBadge>{{ fa(rows.length) }} گزارش</StatusBadge>
    </template>
    <BaseButton
      v-for="row in rows"
      :key="row.id"
      variant="ghost"
      :aria-pressed="selected === row.id"
      class="grid! justify-stretch! gap-2! rounded-lg! border bg-canvas/60 p-3! text-start text-ink!"
      :class="selected === row.id && 'border-s-4 border-s-primary bg-surface!'"
      @click="$emit('select', row.id)"
    >
      <span class="flex items-center justify-between gap-1">
        <b
          >{{ row.report.dayOfWeek }} <bdi dir="ltr">{{ fa(row.report.date) }}</bdi></b
        >
        <ChevronLeft :size="16" class="text-muted" />
      </span>
      <span class="text-xs text-muted">ارسال‌کننده · {{ row.author }}</span>
      <StatusBadge class="justify-self-start" :variant="row.stage.tone">{{ row.stage.label }}</StatusBadge>
      <span class="flex flex-wrap gap-2 text-xs text-muted">
        {{ fa(row.logs.length) }} فعالیت · {{ fa(row.finished) }} تکمیل
        <span v-if="row.extra" class="text-primary">{{ fa(row.extra) }} مازاد</span>
      </span>
    </BaseButton>
  </BaseCard>
</template>
