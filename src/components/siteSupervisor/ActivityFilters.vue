<script setup lang="ts">
import { computed } from 'vue'
import type { Filters } from '../../composables/useSiteSupervisor'
import type { Place } from '../../engines/dailyReportRules'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
const props = defineProps<{ places: Place[] }>()
const filters = defineModel<Filters>({ required: true })
const floors = computed(() =>
  [...new Map(props.places.map((p) => [p.floorId, p.floor]))].map(([value, label]) => ({ value, label })),
)
const units = computed(() =>
  [
    ...new Map(
      props.places
        .filter((p) => !filters.value.floor || p.floorId === filters.value.floor)
        .map((p) => [p.unitId, p.unit]),
    ),
  ].map(([value, label]) => ({ value, label })),
)
const statuses = [
  { value: '', label: 'همه وضعیت‌ها' },
  { value: 'daily', label: 'دستور کار روز' },
  { value: 'planned', label: 'برنامه‌ریزی‌شده' },
  { value: 'locked', label: 'قفل انبار' },
  { value: 'ready', label: 'آزاد' },
  { value: 'entered', label: 'ثبت‌شده در گزارش' },
  { value: 'extra', label: 'فعالیت مازاد' },
  { value: 'finished', label: 'حجم کامل' },
]
</script>
<template>
  <div class="grid grid-cols-2 items-end gap-2 md:grid-cols-5 [&>label]:min-w-0">
    <div class="min-w-0 md:col-span-2">
      <BaseInput
        v-model="filters.term"
        aria-label="جستجوی فعالیت"
        type="search"
        placeholder="جستجوی فعالیت"
        title="جستجوی فعالیت، پیمانکار یا مصالح"
      />
    </div>
    <BaseSelect v-model="filters.status" aria-label="وضعیت فعالیت" :options="statuses" />
    <BaseSelect
      v-model="filters.floor"
      aria-label="فیلتر طبقه"
      :options="[{ value: '', label: 'همه طبقات' }, ...floors]"
    />
    <BaseSelect
      v-model="filters.unit"
      aria-label="فیلتر واحد"
      :options="[{ value: '', label: 'همه واحدها' }, ...units]"
    />
  </div>
</template>
