<script setup lang="ts">
import { computed, ref } from 'vue'
import { ScrollText } from 'lucide-vue-next'
import type { WarehouseData } from '../../services/warehouse'
import { fa, searchKey } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import DataTable from '../ui/DataTable.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{ movements: WarehouseData['movements'] }>()
const direction = ref(''),
  term = ref(''),
  limit = ref(10)
const directions = [
  { value: '', label: 'همه اسناد' },
  { value: 'IN', label: 'ورود' },
  { value: 'OUT', label: 'خروج' },
]
const columns = [
  { slot: 'number', label: 'شماره سند' },
  { slot: 'date', label: 'تاریخ' },
  { slot: 'type', label: 'نوع' },
  { slot: 'item', label: 'کالا' },
  { slot: 'amount', label: 'مقدار' },
  { slot: 'target', label: 'مقصد / مبدأ' },
  { slot: 'operator', label: 'ثبت‌کننده' },
]
const filtered = computed(() =>
  props.movements.filter(
    (t) =>
      (!direction.value || direction.value === t.type) &&
      searchKey(
        [
          t.documentNumber,
          t.date,
          t.item,
          t.operator,
          t.target,
          t.notes,
          t.type === 'OUT' && t.recipient,
        ].join(' '),
      ).includes(searchKey(term.value)),
  ),
)
</script>
<template>
  <BaseCard id="ledger" class="min-w-0 scroll-mt-24">
    <template #header
      ><span class="flex items-center gap-2"
        ><ScrollText :size="18" class="text-primary" />گردش اخیر انبار</span
      ></template
    >
    <div class="mb-4 grid grid-cols-[minmax(0,20rem)_7rem] gap-3">
      <BaseInput
        v-model="term"
        placeholder="جستجوی سند، تاریخ، کالا یا واحد…"
        aria-label="جستجوی اسناد"
        type="search"
      />
      <BaseSelect v-model="direction" :options="directions" aria-label="نوع سند" />
    </div>
    <DataTable :columns="columns" :rows="filtered.slice(0, limit)" class="-mx-3">
      <template #number="{ row }"
        ><bdi dir="ltr" class="font-medium text-primary">{{ fa(row.documentNumber!) }}</bdi></template
      >
      <template #date="{ row }"
        ><bdi dir="ltr">{{ fa(row.date) }}</bdi></template
      >
      <template #type="{ row }"
        ><StatusBadge :variant="row.type === 'IN' ? 'success' : 'gold'">{{
          row.type === 'IN' ? 'ورود' : 'خروج'
        }}</StatusBadge></template
      >
      <template #item="{ row }">{{ fa(row.item) }}</template>
      <template #amount="{ row }">{{ fa(row.quantity.value) }} {{ row.quantity.unit }}</template>
      <template #target="{ row }"
        ><div class="max-w-72 whitespace-normal text-xs leading-5">
          {{ fa(row.target) }}
          <p v-if="row.type === 'OUT'" class="text-muted">{{ row.recipient }}</p>
        </div></template
      >
      <template #operator="{ row }">{{ row.operator }}</template>
    </DataTable>
    <BaseButton v-if="limit < filtered.length" variant="ghost" @click="limit += 10"
      >نمایش اسناد بیشتر</BaseButton
    >
  </BaseCard>
</template>
