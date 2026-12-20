<script setup lang="ts">
import { Boxes, Wrench, Package, ArrowDownToLine, ArrowUpFromLine, History } from 'lucide-vue-next'
import { fa } from '../../utils/persian'
import type { InventoryRows } from '../../composables/useWarehouse'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
import DataTable from '../ui/DataTable.vue'
import StatusBadge from '../ui/StatusBadge.vue'
defineProps<{ rows: InventoryRows; canWrite: boolean }>()
const category = defineModel<string>('category', { required: true })
const term = defineModel<string>('term', { required: true })
defineEmits<{ show: [name: string, id: string] }>()
const categories = [
  ['all', 'همه'],
  ['material', 'مصالح مصرفی'],
  ['tool', 'ابزار و تجهیزات'],
  ['low', 'کمبود / اتمام موجودی'],
] as const
const columns = [
  { slot: 'name', label: 'نام کالا و واحد' },
  { slot: 'stock', label: 'موجودی' },
  { slot: 'min', label: 'آستانه' },
  { slot: 'state', label: 'وضعیت' },
  { slot: 'actions', label: 'عملیات' },
]
</script>
<template>
  <BaseCard class="min-w-0">
    <template #header
      ><span class="flex items-center gap-2"
        ><Boxes :size="19" class="text-primary" />موجودی انبار</span
      ></template
    >
    <template #actions
      ><div class="w-1/2 max-w-56 font-normal">
        <BaseInput v-model="term" placeholder="جستجوی کالا…" aria-label="جستجوی کالا" type="search" /></div
    ></template>
    <div class="mb-4 flex flex-wrap gap-2">
      <BaseButton
        v-for="[key, label] in categories"
        :key="key"
        class="rounded-full! border px-3! py-1.5! text-xs!"
        :variant="category === key ? 'primary' : 'ghost'"
        :aria-pressed="category === key"
        @click="category = key"
        >{{ label }}</BaseButton
      >
    </div>
    <DataTable :columns="columns" :rows="rows" class="-mx-3">
      <template #name="{ row }"
        ><BaseButton
          variant="ghost"
          class="px-0! py-0! text-start text-ink!"
          @click="$emit('show', 'history', row.id)"
        >
          <component :is="row.kind === 'tool' ? Wrench : Package" :size="17" class="text-muted" />
          <span
            >{{ fa(row.name) }}<small class="block text-xs text-muted">{{ row.unit }}</small></span
          >
        </BaseButton></template
      >
      <template #stock="{ row }"
        ><b>{{ fa(row.onHand) }}</b></template
      >
      <template #min="{ row }">{{ fa(row.reorderThreshold) }}</template>
      <template #state="{ row }"
        ><StatusBadge :variant="row.tone">{{ row.status }}</StatusBadge></template
      >
      <template #actions="{ row }"
        ><div class="flex">
          <BaseButton
            v-if="canWrite"
            variant="ghost"
            class="p-2! text-success!"
            title="ورود"
            :aria-label="'ورود ' + row.name"
            @click="$emit('show', 'in', row.id)"
            ><ArrowDownToLine :size="16"
          /></BaseButton>
          <BaseButton
            v-if="canWrite"
            variant="ghost"
            class="p-2!"
            title="خروج"
            :disabled="row.onHand <= 0"
            :aria-label="'خروج ' + row.name"
            @click="$emit('show', 'out', row.id)"
            ><ArrowUpFromLine :size="16"
          /></BaseButton>
          <BaseButton
            variant="ghost"
            class="p-2!"
            title="کارتکس کالا"
            :aria-label="'کارتکس ' + row.name"
            @click="$emit('show', 'history', row.id)"
            ><History :size="16"
          /></BaseButton></div
      ></template>
    </DataTable>
  </BaseCard>
</template>
