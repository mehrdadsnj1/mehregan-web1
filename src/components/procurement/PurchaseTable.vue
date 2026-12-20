<script setup lang="ts">
import { fa } from '../../utils/persian'
import type { PurchaseRow } from '../../services/procurement'
import BaseButton from '../ui/BaseButton.vue'
import DataTable from '../ui/DataTable.vue'
import StatusBadge from '../ui/StatusBadge.vue'
defineProps<{ rows: PurchaseRow[] }>()
defineEmits<{ select: [id: string] }>()
const columns = [
  { slot: 'code', label: 'درخواست و کالا' },
  { slot: 'source', label: 'منشأ درخواست' },
  { slot: 'date', label: 'موعد نیاز' },
  { slot: 'vendor', label: 'تأمین‌کننده' },
  { slot: 'stage', label: 'مرحله' },
  { slot: 'actions', label: 'عملیات' },
]
</script>
<template>
  <DataTable :columns="columns" :rows="rows">
    <template #code="{ row }"
      ><BaseButton variant="ghost" class="px-0! py-0! text-primary!" @click="$emit('select', row.id)"
        ><bdi dir="ltr">{{ row.code }}</bdi
        >{{ row.title }}</BaseButton
      >
      <p class="text-xs text-muted">{{ row.quantity }}</p></template
    >
    <template #source="{ row }"
      >{{ row.source }}
      <p class="max-w-56 whitespace-normal text-xs text-muted">{{ row.task }}</p></template
    >
    <template #date="{ row }"
      ><bdi dir="ltr">{{ fa(row.request.requiredBy ?? '—') }}</bdi>
      <StatusBadge v-if="row.risk" variant="danger">{{ row.risk }}</StatusBadge></template
    >
    <template #vendor="{ row }">{{ row.vendor || '—' }}</template>
    <template #stage="{ row }"
      ><StatusBadge :variant="row.stage.tone">{{ row.stage.short }}</StatusBadge></template
    >
    <template #actions="{ row }"
      ><BaseButton variant="outline" class="text-xs!" @click="$emit('select', row.id)"
        >جزئیات</BaseButton
      ></template
    >
  </DataTable>
</template>
