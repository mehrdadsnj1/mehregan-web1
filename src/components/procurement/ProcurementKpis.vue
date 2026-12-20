<script setup lang="ts">
import { ClipboardCheck, ShoppingCart, Truck, TriangleAlert } from 'lucide-vue-next'
import type { PurchaseRow } from '../../services/procurement'
import MetricCard from '../ui/MetricCard.vue'
const props = defineProps<{ requests: PurchaseRow[]; stage: string }>()
defineEmits<{ filter: [stage: string] }>()
const metrics = [
  { label: 'در انتظار تأیید مدیر پروژه', value: 'requested', tone: 'muted', icon: ClipboardCheck },
  { label: 'در حال استعلام و خرید', value: 'referred', tone: 'gold', icon: ShoppingCart },
  { label: 'در مسیر کارگاه', value: 'sent', tone: 'primary', icon: Truck },
  { label: 'فوری / ریسک تأخیر', value: 'risk', tone: 'danger', icon: TriangleAlert },
] as const
function count(stage: string) {
  return props.requests.filter((r) => (stage === 'risk' ? r.risk : r.stage.value === stage)).length
}
</script>
<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <MetricCard
      v-for="m in metrics"
      :key="m.value"
      :label="m.label"
      :value="count(m.value)"
      :active="stage === m.value"
      :tone="m.tone"
      :icon="m.icon"
      @click="$emit('filter', m.value)"
    />
  </div>
</template>
