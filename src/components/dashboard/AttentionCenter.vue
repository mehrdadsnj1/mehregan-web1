<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, BellRing, ClipboardCheck, PackageOpen, ReceiptText, ShoppingCart } from 'lucide-vue-next'
import type { DashboardAction } from '../../types/dashboard'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import EmptyState from '../ui/EmptyState.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import BaseTabs from '../ui/BaseTabs.vue'

const props = defineProps<{ actions: DashboardAction[] }>()
const destinations = {
  warehouse: { label: 'انبار', icon: PackageOpen },
  purchases: { label: 'خرید', icon: ShoppingCart },
  reviews: { label: 'بررسی', icon: ClipboardCheck },
  statements: { label: 'مالی', icon: ReceiptText },
}
const priorities = {
  urgent: { label: 'فوری', tone: 'danger' },
  attention: { label: 'پیگیری', tone: 'gold' },
  normal: { label: 'در انتظار', tone: 'neutral' },
} as const
const tab = ref('all')
const tabs = computed(() => [
  { label: 'همه', value: 'all' },
  ...Object.entries(destinations).flatMap(([value, { label }]) => {
    const count = props.actions.filter((a) => a.to.name === value).length
    return count ? [{ value, label: label + ' (' + fa(count) + ')' }] : []
  }),
])
watch(tabs, (list) => {
  if (!list.some((t) => t.value === tab.value)) tab.value = 'all'
})
const visible = computed(() => props.actions.filter((a) => tab.value === 'all' || a.to.name === tab.value))
</script>
<template>
  <BaseCard id="attention" class="scroll-mt-24">
    <template #header>
      <h2 class="flex items-center gap-2">
        <BellRing :size="18" class="text-primary" />کارتابل اقدامات فوری مدیر پروژه
      </h2>
      <StatusBadge variant="gold">{{ fa(actions.length) }} مورد</StatusBadge>
    </template>
    <template v-if="actions.length">
      <BaseTabs v-model="tab" class="-mt-3 gap-2! text-xs" :tabs="tabs" />
      <div :key="tab" class="max-h-96 divide-y overflow-y-auto pe-1">
        <RouterLink
          v-for="action in visible"
          :key="JSON.stringify(action.to)"
          :to="action.to"
          class="group flex items-center gap-2 rounded-md p-2.5 hover:bg-canvas focus-visible:-outline-offset-2 sm:gap-3"
        >
          <span class="hidden rounded-md bg-canvas p-2 text-primary sm:block">
            <component :is="destinations[action.to.name].icon" :size="18" />
          </span>
          <div class="min-w-0 grow">
            <strong class="text-[13px]">{{ fa(action.title) }}</strong>
            <p class="mt-1 text-xs leading-5 text-muted">{{ fa(action.detail) }}</p>
          </div>
          <StatusBadge class="shrink-0" :variant="priorities[action.priority].tone">{{
            priorities[action.priority].label
          }}</StatusBadge>
          <span class="sr-only">{{ destinations[action.to.name].label }}</span>
          <ArrowLeft :size="15" class="text-muted group-hover:text-primary" />
        </RouterLink>
      </div>
    </template>
    <EmptyState v-else title="اقدام بازی در کارتابل شما نیست" />
  </BaseCard>
</template>
