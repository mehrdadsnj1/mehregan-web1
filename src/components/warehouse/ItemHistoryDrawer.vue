<script setup lang="ts">
import { computed } from 'vue'
import type { WarehouseData } from '../../services/warehouse'
import { fa } from '../../utils/persian'
import BaseDrawer from '../ui/BaseDrawer.vue'
import EmptyState from '../ui/EmptyState.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{ data: WarehouseData; itemId: string }>()
const open = defineModel<boolean>({ required: true })
const item = computed(() => props.data.items.find((i) => i.id === props.itemId))
const movements = computed(() => props.data.movements.filter((t) => t.itemId === props.itemId))
</script>
<template>
  <BaseDrawer v-model="open" title="کارتکس و گردش کالا">
    <div v-if="item" class="flex justify-between rounded-lg bg-canvas p-4">
      <b>{{ fa(item.name) }}</b><span>مانده {{ fa(item.onHand) }} {{ item.unit }}</span>
    </div>
    <div v-for="t in movements" :key="t.id" class="space-y-2 border-b py-4">
      <div class="flex items-center gap-2">
        <StatusBadge :variant="t.type === 'IN' ? 'success' : 'gold'">{{
          t.type === 'IN' ? 'ورود' : 'خروج'
        }}</StatusBadge>
        <strong>{{ fa(t.quantity.value) }} {{ t.quantity.unit }}</strong>
        <bdi dir="ltr" class="ms-auto">{{ fa(t.documentNumber!) }}</bdi>
      </div>
      <p>{{ fa(t.target) }}</p>
      <p v-if="t.type === 'OUT' && t.recipient">تحویل به {{ t.recipient }}</p>
      <p v-if="t.notes" class="wrap-anywhere text-muted">{{ fa(t.notes) }}</p>
      <p class="text-xs text-muted">
        {{ t.operator }} · <bdi dir="ltr">{{ fa(t.date) }}</bdi>
      </p>
    </div>
    <EmptyState v-if="!movements.length" title="سندی برای این کالا ثبت نشده است." />
  </BaseDrawer>
</template>
