<script setup lang="ts">
import { CalendarClock, PackageMinus, ShoppingCart, ArrowDownUp } from 'lucide-vue-next'
import type { WarehouseData } from '../../services/warehouse'
import MetricCard from '../ui/MetricCard.vue'
defineProps<{ data: WarehouseData }>()
defineEmits<{ focus: [target: string] }>()
</script>
<template>
  <div class="grid grid-cols-2 gap-3" :class="data.openCount === null ? 'lg:grid-cols-3' : 'lg:grid-cols-4'">
    <MetricCard
      label="کسری برنامه زمان‌بندی"
      :value="data.shortages.length"
      tone="gold"
      :icon="CalendarClock"
      @click="$emit('focus', 'schedule')"
    />
    <MetricCard
      label="نزدیک به اتمام یا ناموجود"
      :value="data.stock.length"
      tone="danger"
      :icon="PackageMinus"
      @click="$emit('focus', 'stock')"
    />
    <MetricCard
      v-if="data.openCount !== null"
      label="درخواست‌های خرید باز"
      :value="data.openCount"
      tone="primary"
      :icon="ShoppingCart"
      @click="$router.push('/purchases')"
    />
    <MetricCard
      label="اسناد امروز انبار"
      :value="data.todayCount"
      tone="muted"
      :icon="ArrowDownUp"
      @click="$emit('focus', 'ledger')"
    />
  </div>
</template>
