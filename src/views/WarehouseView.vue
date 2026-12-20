<script setup lang="ts">
import { ArrowDownToLine, ArrowUpFromLine, Plus } from 'lucide-vue-next'
import { useWarehouse } from '../composables/useWarehouse'
import { fa } from '../utils/persian'
import BaseButton from '../components/ui/BaseButton.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import WarehouseKpis from '../components/warehouse/WarehouseKpis.vue'
import InventoryTable from '../components/warehouse/InventoryTable.vue'
import AlertsCenter from '../components/warehouse/AlertsCenter.vue'
import MovementsLedger from '../components/warehouse/MovementsLedger.vue'
import CheckInModal from '../components/warehouse/CheckInModal.vue'
import CheckOutModal from '../components/warehouse/CheckOutModal.vue'
import ItemHistoryDrawer from '../components/warehouse/ItemHistoryDrawer.vue'
import PurchaseRequestModal from '../components/procurement/PurchaseRequestModal.vue'
const {
  data,
  error,
  inventory,
  term,
  category,
  panel,
  itemId,
  alert,
  alertTab,
  canWrite,
  canRequest,
  show,
  focus,
} = useWarehouse()
</script>
<template>
  <EmptyState v-if="error" :title="error.message" />
  <div v-else-if="data" class="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 pb-12">
    <header class="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-4">
      <div>
        <h2 class="text-lg font-bold">مدیریت انبار و کنترل موجودی</h2>
        <p class="mt-1 text-xs text-muted">
          {{ fa(data.choices.project) }} · تاریخ دمو <bdi dir="ltr">{{ fa(data.choices.today) }}</bdi>
        </p>
      </div>
      <div class="flex flex-wrap gap-2 max-sm:grid max-sm:w-full">
        <BaseButton v-if="canWrite" @click="show('in')"
          ><ArrowDownToLine :size="16" />ثبت ورود به انبار</BaseButton
        >
        <BaseButton v-if="canWrite" variant="outline" @click="show('out')"
          ><ArrowUpFromLine :size="16" />ثبت خروج از انبار به کارگاه</BaseButton
        >
        <BaseButton v-if="canRequest" variant="accent" @click="show('request')"
          ><Plus :size="16" />ثبت درخواست خرید</BaseButton
        >
      </div>
    </header>
    <WarehouseKpis :data="data" @focus="focus" />
    <div class="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)]">
      <InventoryTable
        v-model:term="term"
        v-model:category="category"
        :rows="inventory"
        :can-write="canWrite"
        @show="show"
      />
      <AlertsCenter
        v-model="alertTab"
        class="max-xl:row-start-1"
        :data="data"
        :can-request="canRequest"
        @request="show('request', '', $event)"
      />
    </div>
    <MovementsLedger :movements="data.movements" />
    <CheckInModal
      v-if="panel === 'in' && canWrite"
      :model-value="true"
      :data="data"
      :item-id="itemId"
      @update:model-value="show('')"
    />
    <CheckOutModal
      v-if="panel === 'out' && canWrite"
      :model-value="true"
      :data="data"
      :item-id="itemId"
      @update:model-value="show('')"
    />
    <ItemHistoryDrawer
      v-if="panel === 'history'"
      :model-value="true"
      :data="data"
      :item-id="itemId"
      @update:model-value="show('')"
    />
    <PurchaseRequestModal
      v-if="panel === 'request' && canRequest"
      :model-value="true"
      :choices="data.choices"
      :alert="alert"
      @update:model-value="show('')"
    />
  </div>
</template>
