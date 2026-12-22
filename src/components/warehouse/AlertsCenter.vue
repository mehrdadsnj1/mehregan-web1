<script setup lang="ts">
import { computed } from 'vue'
import { BellRing, ShoppingCart } from 'lucide-vue-next'
import { fa } from '../../utils/persian'
import type { WarehouseData, StockAlert } from '../../services/warehouse'
import BaseCard from '../ui/BaseCard.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import BaseButton from '../ui/BaseButton.vue'
import EmptyState from '../ui/EmptyState.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{ data: WarehouseData; canRequest: boolean }>()
const tab = defineModel<string>({ required: true })
defineEmits<{ request: [alert: StockAlert] }>()
const tabs = computed(() => [
  { label: 'زمان‌بندی (' + fa(props.data.shortages.length) + ')', value: 'schedule' },
  { label: 'موجودی (' + fa(props.data.stock.length) + ')', value: 'stock' },
])
const alerts = computed<StockAlert[]>(() => (tab.value === 'stock' ? props.data.stock : props.data.shortages))
</script>
<template>
  <BaseCard id="alerts" class="min-w-0 scroll-mt-24">
    <template #header
      ><span class="flex items-center gap-2"
        ><BellRing :size="18" class="text-warning" />مرکز هشدارها</span
      ></template
    >
    <BaseTabs v-model="tab" class="-mt-2 text-sm font-medium" :tabs="tabs" />
    <div class="max-h-[455px] divide-y overflow-y-auto pe-1">
      <article
        v-for="a in alerts"
        :key="a.taskId + a.itemId"
        class="space-y-2 py-4 focus:bg-surface/50"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <strong>{{ fa(a.item.name) }}</strong>
          <StatusBadge v-if="a.source === 'schedule'" :variant="a.days < 3 ? 'danger' : 'warning'">{{
            a.days ? fa(a.days) + ' روز تا اجرا' : 'اجرای امروز'
          }}</StatusBadge>
          <StatusBadge v-else variant="danger">{{
            a.item.onHand ? 'نزدیک به اتمام' : 'اتمام موجودی'
          }}</StatusBadge>
        </div>
        <template v-if="a.source === 'schedule'">
          <p class="text-xs leading-5 text-muted">{{ a.location }}</p>
          <p class="text-xs">
            نیاز {{ fa(a.required) }} · موجودی {{ fa(a.item.onHand) }} ·
            <b class="text-danger">کسری {{ fa(a.missing) }} {{ a.item.unit }}</b>
          </p>
        </template>
        <p v-else class="text-xs leading-6 text-muted">
          موجودی {{ fa(a.item.onHand) }} {{ a.item.unit }} · آستانه {{ fa(a.item.reorderThreshold) }}<br />آیا
          نیاز به سفارش مجدد دارید؟
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge v-for="p in a.active" :key="p.code" variant="gold"
            ><bdi dir="ltr">{{ fa(p.code) }}</bdi> · {{ p.status }}</StatusBadge
          >
          <BaseButton
            v-if="canRequest"
            variant="outline"
            class="py-1.5! text-xs!"
            @click="$emit('request', a)"
            ><ShoppingCart :size="14" />ثبت درخواست خرید</BaseButton
          >
        </div>
      </article>
      <EmptyState v-if="!alerts.length" title="هشدار فعالی ندارید." />
    </div>
  </BaseCard>
</template>
