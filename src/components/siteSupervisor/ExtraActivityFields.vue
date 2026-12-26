<script setup lang="ts">
import { computed } from 'vue'
import type { DailyTaskLog } from '../../types/dailyReport'
import type { TaskLocation } from '../../types/project'
import type { DailyWorkspace } from '../../services/dailyReports'
import { extraActivities } from '../../engines/dailyReportRules'
import { fa } from '../../utils/persian'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import LocationFields from './LocationFields.vue'

const props = defineProps<{ data: DailyWorkspace; log: DailyTaskLog }>()
const choices = computed(() => extraActivities(props.data, props.log.location))
const options = computed(() => [
  { value: '', label: 'عنوان دلخواه' },
  ...choices.value.map((item) => ({ value: item.id, label: fa(item.name) })),
])
// The WBS reference is separate from the extra's unique allocation and report ID.
function choose(id = '') {
  const choice = choices.value.find((item) => item.id === id)
  if (choice) props.log.wbsItemId = choice.id
  else delete props.log.wbsItemId
  props.log.title = choice?.name ?? ''
  props.log.trade = choice?.specialty ?? 'عمومی'
  props.log.quantity.unit = choice?.unit ?? 'مترمربع'
}
function move(location: TaskLocation) {
  if (props.log.wbsItemId) choose()
  props.log.location = location
}
</script>
<template>
  <LocationFields :model-value="log.location" :places="data.places" @update:model-value="move" />
  <BaseSelect
    v-if="choices.length"
    label="فعالیت این فضا"
    :model-value="log.wbsItemId ?? ''"
    :options="options"
    @update:model-value="choose"
  />
  <BaseInput v-if="!log.wbsItemId" v-model="log.title" label="عنوان فعالیت مازاد" required />
</template>
