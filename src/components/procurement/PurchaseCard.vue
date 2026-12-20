<script setup lang="ts">
import { CalendarDays, ChevronLeft } from 'lucide-vue-next'
import type { PurchaseRow } from '../../services/procurement'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
defineProps<{ row: PurchaseRow }>()
</script>
<template>
  <BaseButton
    variant="ghost"
    class="grid! w-full grid-cols-1 gap-3! rounded-lg! border bg-card p-3! text-start text-ink! hover:border-accent hover:bg-card!"
    :class="row.risk && 'border-s-[3px] border-s-danger'"
  >
    <span class="flex items-center justify-between gap-1">
      <bdi dir="ltr" class="text-xs font-bold text-primary">{{ row.code }}</bdi>
      <StatusBadge v-if="row.risk" variant="danger">{{ row.risk }}</StatusBadge>
      <ChevronLeft v-else :size="15" class="text-muted" />
    </span>
    <span class="grid gap-1 wrap-anywhere"
      ><strong>{{ row.title }}</strong
      ><span class="text-xs text-muted">{{ row.quantity }}</span></span
    >
    <span class="grid justify-items-start gap-1">
      <StatusBadge>{{ row.source }}</StatusBadge>
      <span v-if="row.task || row.vendor" class="text-xs leading-5 text-muted">{{
        row.task || row.vendor
      }}</span>
    </span>
    <span class="flex items-center gap-1 border-t pt-2 text-xs text-muted"
      ><CalendarDays :size="14" />موعد نیاز
      <bdi dir="ltr" class="ms-auto text-ink">{{ fa(row.request.requiredBy ?? '—') }}</bdi></span
    >
  </BaseButton>
</template>
