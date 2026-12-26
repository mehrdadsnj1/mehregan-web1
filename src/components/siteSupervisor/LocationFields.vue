<script setup lang="ts">
import { computed } from 'vue'
import type { TaskLocation } from '../../types/project'
import type { Place } from '../../engines/dailyReportRules'
import BaseSelect from '../ui/BaseSelect.vue'
const props = defineProps<{ places: Place[] }>()
const location = defineModel<TaskLocation>({ required: true })
const floors = computed(() =>
  [...new Map(props.places.map((p) => [p.floorId, p.floor]))].map(([value, label]) => ({ value, label })),
)
const units = computed(() =>
  [
    ...new Map(
      props.places.filter((p) => p.floorId === location.value.floorId).map((p) => [p.unitId, p.unit]),
    ),
  ].map(([value, label]) => ({ value, label })),
)
const spaces = computed(() =>
  props.places
    .filter((p) => p.unitId === location.value.unitId && p.floorId === location.value.floorId)
    .map((p) => ({ value: p.spaceId, label: p.space })),
)
</script>
<template>
  <div class="grid min-w-0 grid-cols-2 gap-2">
    <BaseSelect
      label="طبقه"
      :model-value="location.floorId"
      :options="[{ value: '', label: 'انتخاب طبقه' }, ...floors]"
      @update:model-value="location = { floorId: $event ?? '', unitId: '', spaceId: '' }"
    />
    <BaseSelect
      label="واحد"
      :disabled="!location.floorId"
      :model-value="location.unitId"
      :options="[{ value: '', label: 'انتخاب واحد' }, ...units]"
      @update:model-value="location = { ...location, unitId: $event ?? '', spaceId: '' }"
    />
    <div class="col-span-2">
      <BaseSelect
        label="فضا"
        :model-value="location.spaceId"
        :disabled="!location.unitId"
        :options="[{ value: '', label: 'انتخاب فضا' }, ...spaces]"
        @update:model-value="location = { ...location, spaceId: $event ?? '' }"
      />
    </div>
  </div>
</template>
