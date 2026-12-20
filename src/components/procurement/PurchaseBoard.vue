<script setup lang="ts">
import { computed } from 'vue'
import { stages } from '../../engines/procurementRules'
import { fa } from '../../utils/persian'
import type { PurchaseRow } from '../../services/procurement'
import StatusBadge from '../ui/StatusBadge.vue'
import PurchaseCard from './PurchaseCard.vue'
const props = defineProps<{ rows: PurchaseRow[] }>()
defineEmits<{ select: [id: string] }>()
const columns = computed(() =>
  stages.map((s) => ({ ...s, rows: props.rows.filter((r) => r.stage.value === s.value) })),
)
</script>
<template>
  <div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
    <section
      v-for="column in columns"
      :key="column.value"
      class="min-w-0 rounded-lg border bg-surface/40 p-3"
    >
      <h3 class="mb-3 flex items-center justify-between gap-1 text-[13px] font-bold">
        {{ column.label }} <StatusBadge :variant="column.tone">{{ fa(column.rows.length) }}</StatusBadge>
      </h3>
      <div class="grid gap-3">
        <PurchaseCard v-for="row in column.rows" :key="row.id" :row="row" @click="$emit('select', row.id)" />
        <p
          v-if="!column.rows.length"
          class="rounded-lg border border-dashed py-8 text-center text-xs text-muted"
        >
          درخواستی در این مرحله نیست
        </p>
      </div>
    </section>
  </div>
</template>
