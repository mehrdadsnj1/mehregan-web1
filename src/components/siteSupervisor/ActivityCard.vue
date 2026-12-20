<script setup lang="ts">
import { MapPin, PencilLine, LockKeyhole } from 'lucide-vue-next'
import type { DailyRow } from '../../composables/useSiteSupervisor'
import { fa } from '../../utils/persian'
import { taskStatusLabels } from '../../types/dailyReport'
import StatusBadge from '../ui/StatusBadge.vue'
import BaseButton from '../ui/BaseButton.vue'
import MaterialBalance from './MaterialBalance.vue'
defineProps<{ row: DailyRow; canEdit: boolean }>()
defineEmits<{ edit: [] }>()
</script>
<template>
  <article
    class="grid min-w-0 gap-3 rounded-lg border p-3 sm:p-4"
    :class="row.state.check.blocked && !row.done ? 'border-danger/35' : 'bg-canvas/40'"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h4 class="text-base font-bold">
        {{ fa(row.title) }}
        <span v-if="row.log.contractorName" class="text-sm font-normal text-muted"
          >· {{ fa(row.log.contractorName) }}</span
        >
      </h4>
      <div class="flex flex-wrap gap-1">
        <StatusBadge v-if="row.log.source === 'extra'" variant="gold">فعالیت مازاد</StatusBadge>
        <StatusBadge v-if="row.recorded" variant="primary"
          >{{ taskStatusLabels[row.log.status] }} · {{ fa(row.log.quantity.value) }}
          {{ row.log.quantity.unit }}</StatusBadge
        >
        <StatusBadge v-if="row.done" variant="success">حجم ثبت‌شده کامل است</StatusBadge>
        <StatusBadge v-else-if="row.state.check.blocked" variant="danger"
          ><LockKeyhole :size="12" />قفل‌شده (انبار)</StatusBadge
        >
        <StatusBadge v-else-if="row.ordered || row.due" variant="gold">دستور کار روز</StatusBadge>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
      <span class="flex items-center gap-1"><MapPin :size="14" />{{ row.place }}</span>
      <span v-if="row.start"
        >شروع برنامه <bdi dir="ltr">{{ fa(row.start) }}</bdi></span
      >
    </div>
    <MaterialBalance v-if="!row.done" :state="row.state" compact />
    <div class="flex flex-wrap items-center gap-3">
      <div v-if="row.state.limit" class="grid min-w-40 flex-1 gap-2">
        <div class="flex justify-between gap-2 text-xs">
          <span
            >کارکرد تجمعی {{ fa(row.state.total) }} از {{ fa(row.state.limit) }}
            {{ row.log.quantity.unit }}</span
          ><b>{{ fa(row.state.percent) }}٪</b>
        </div>
        <div class="h-1.5 overflow-hidden rounded-full bg-surface">
          <div class="h-full rounded-full bg-primary" :style="{ width: row.state.percent + '%' }" />
        </div>
      </div>
      <BaseButton
        v-if="canEdit && !row.done"
        class="ms-auto max-sm:w-full"
        :variant="row.state.check.blocked ? 'outline' : 'primary'"
        @click="$emit('edit')"
      >
        <PencilLine :size="15" />{{
          row.recorded ? 'ویرایش پیش‌نویس' : row.state.check.blocked ? 'جزئیات قفل و پیش‌نویس' : 'ثبت پیشرفت'
        }}
      </BaseButton>
    </div>
  </article>
</template>
