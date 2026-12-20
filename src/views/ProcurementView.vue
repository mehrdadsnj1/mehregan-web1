<script setup lang="ts">
import { Columns3, Table2, Plus } from 'lucide-vue-next'
import { useProcurement } from '../composables/useProcurement'
import { fa } from '../utils/persian'
import { stages } from '../engines/procurementRules'
import BaseButton from '../components/ui/BaseButton.vue'
import BaseInput from '../components/ui/BaseInput.vue'
import BaseTabs from '../components/ui/BaseTabs.vue'
import BaseCard from '../components/ui/BaseCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import ProcurementKpis from '../components/procurement/ProcurementKpis.vue'
import PurchaseBoard from '../components/procurement/PurchaseBoard.vue'
import PurchaseTable from '../components/procurement/PurchaseTable.vue'
import PurchaseDetailDrawer from '../components/procurement/PurchaseDetailDrawer.vue'
import PurchaseRequestModal from '../components/procurement/PurchaseRequestModal.vue'
const { data, error, mode, stage, term, selected, creating, detail, filtered, filter, auth } =
  useProcurement()
function showBoard() {
  mode.value = 'board'
  stage.value = 'all'
}
const tabs = [
  { value: 'all', label: 'همه' },
  ...stages.map((s) => ({ value: s.value, label: s.short })),
  { value: 'risk', label: 'فوری / تأخیر' },
]
</script>
<template>
  <EmptyState v-if="error" :title="error.message" />
  <div v-else-if="data" class="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 pb-12">
    <header class="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-4">
      <div>
        <h2 class="text-lg font-bold">تابلوی بازرگانی و پیگیری خرید</h2>
        <p class="mt-1 text-xs text-muted">{{ fa(data.choices.project) }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-3 max-sm:w-full max-sm:[&>label]:w-full">
        <BaseInput
          v-model="term"
          placeholder="جستجوی کالا، کد یا تأمین‌کننده…"
          aria-label="جستجوی درخواست"
          type="search"
        />
        <div class="flex rounded-lg border bg-canvas p-1">
          <BaseButton
            :variant="mode === 'board' ? 'primary' : 'ghost'"
            :aria-pressed="mode === 'board'"
            class="py-1! text-xs!"
            @click="showBoard"
            ><Columns3 :size="15" />کانبان</BaseButton
          >
          <BaseButton
            :variant="mode === 'table' ? 'primary' : 'ghost'"
            :aria-pressed="mode === 'table'"
            class="py-1! text-xs!"
            @click="mode = 'table'"
            ><Table2 :size="15" />جدول</BaseButton
          >
        </div>
        <BaseButton v-if="auth.can('procurement.create')" @click="creating = true"
          ><Plus :size="16" />ثبت درخواست خرید</BaseButton
        >
      </div>
    </header>
    <ProcurementKpis :requests="data.requests" :stage="stage" @filter="filter" />
    <PurchaseBoard v-if="mode === 'board'" :rows="filtered" @select="selected = $event" />
    <BaseCard v-else class="min-w-0">
      <BaseTabs v-model="stage" class="mb-4" :tabs="tabs" />
      <PurchaseTable :rows="filtered" @select="selected = $event" />
    </BaseCard>
    <PurchaseRequestModal
      v-if="creating && auth.can('procurement.create')"
      v-model="creating"
      :choices="data.choices"
    />
    <PurchaseDetailDrawer
      v-if="detail"
      :key="detail.id"
      :model-value="true"
      :row="detail"
      :buyers="data.buyers"
      @update:model-value="selected = ''"
    />
  </div>
</template>
