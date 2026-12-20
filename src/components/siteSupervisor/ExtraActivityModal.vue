<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DailyReport, DailyTaskLog } from '../../types/dailyReport'
import type { DailyWorkspace } from '../../services/dailyReports'
import { blankLog, copyForm } from '../../composables/useSiteSupervisor'
import { byDay, samePlace } from '../../engines/dailyReportRules'
import { fa } from '../../utils/persian'
import BaseModal from '../ui/BaseModal.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import LocationFields from './LocationFields.vue'
import ProgressForm from './ProgressForm.vue'
const props = defineProps<{
  data: DailyWorkspace
  draft: DailyReport
  log: DailyTaskLog
  canSend: boolean
  pending: boolean
  error: string
}>()
const emit = defineEmits<{ save: [draft: DailyReport, submit: boolean]; close: [] }>()
const kind = ref('new'),
  place = ref({ floorId: '', unitId: '', spaceId: '' }),
  selected = ref<DailyTaskLog>()
const choices = computed(() =>
  props.data.tasks
    .filter(
      (r) =>
        samePlace(r.task.location, place.value) &&
        byDay(r.start) > byDay(props.draft.date) &&
        r.task.progressPercent < 100 &&
        !props.draft.taskLogs.some((l) => l.taskId === r.task.id),
    )
    .map((r) => ({ value: r.task.id, label: fa(r.task.name + ' · ' + r.start) })),
)
const locked = computed(() =>
  props.draft.media.some(
    (m) => m.taskId === props.log.taskId || (selected.value && m.taskId === selected.value.taskId),
  ),
)
function choose(id = '') {
  const log = blankLog(props.data, id, place.value)
  selected.value = id ? { ...copyForm(log), id: props.log.id, source: 'extra' } : undefined
}
</script>
<template>
  <BaseModal :model-value="true" title="ثبت فعالیت مازاد" @update:model-value="emit('close')">
    <div class="grid grid-cols-1 gap-4">
      <BaseTabs
        v-if="!locked"
        v-model="kind"
        :tabs="[
          { value: 'new', label: 'خارج از برنامه' },
          { value: 'future', label: 'از فعالیت‌های آتی' },
        ]"
      />
      <template v-if="kind === 'future' && !locked">
        <LocationFields v-model="place" :places="data.places" @update:model-value="selected = undefined" />
        <BaseSelect
          :model-value="selected?.taskId ?? ''"
          label="فعالیت آتی"
          :options="[
            { value: '', label: choices.length ? 'انتخاب فعالیت' : 'فعالیتی در این محل یافت نشد' },
            ...choices,
          ]"
          @update:model-value="choose"
        />
      </template>
      <ProgressForm v-if="kind === 'new'" v-bind="props" @save="(draft, send) => emit('save', draft, send)" />
      <ProgressForm
        v-else-if="selected"
        v-bind="props"
        :log="selected"
        @save="(draft, send) => emit('save', draft, send)"
      />
    </div>
  </BaseModal>
</template>
