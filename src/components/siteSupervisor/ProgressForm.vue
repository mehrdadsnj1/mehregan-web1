<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import type { DailyReport, DailyTaskLog } from '../../types/dailyReport'
import type { DailyWorkspace } from '../../services/dailyReports'
import { activityPlace, inspectActivity, isUnplanned, samePlace } from '../../engines/dailyReportRules'
import { units } from '../../types/wbs'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import ExtraActivityFields from './ExtraActivityFields.vue'
import MaterialBalance from './MaterialBalance.vue'
import ReportPhotos from './ReportPhotos.vue'

const props = defineProps<{
  data: DailyWorkspace
  draft: DailyReport
  log: DailyTaskLog
  canSend: boolean
  pending: boolean
  error: string
}>()
const emit = defineEmits<{ save: [draft: DailyReport, submit: boolean] }>()
const busy = ref(false)
const state = computed(() => inspectActivity(props.data, props.log, props.draft.date))
const task = computed(() => props.data.tasks.find((r) => r.task.id === props.log.taskId))
const place = computed(() => activityPlace(props.data.places, props.log.location, task.value?.task.spaceName))
const extra = computed(() => isUnplanned(props.log))
const exists = computed(() => props.draft.taskLogs.some((l) => l.id === props.log.id))
const completed = computed({
  get: () => props.log.status === 'completed',
  set: (v) => (props.log.status = v ? 'completed' : 'inProgress'),
})
const materials = computed(() =>
  props.data.items
    .filter((i) => !props.log.materialsConsumed.some((m) => m.itemId === i.id))
    .map((i) => ({ value: i.id, label: fa(i.name) })),
)
const otherBlocked = computed(() =>
  props.draft.taskLogs.some(
    (l) => l.id !== props.log.id && inspectActivity(props.data, l, props.draft.date).check.blocked,
  ),
)
const disabled = computed(
  () =>
    busy.value ||
    props.pending ||
    state.value.over ||
    !props.data.places.some((p) => samePlace(p, props.log.location)) ||
    (extra.value && !props.log.title?.trim()) ||
    (completed.value && state.value.check.blocked),
)
const required = computed(() => task.value?.task.requiredMaterials.map((m) => m.itemId) ?? [])
const options = units.map((value) => ({ value, label: value }))
function addItem(id = '') {
  const item = props.data.items.find((i) => i.id === id)
  if (item) props.log.materialsConsumed.push({ itemId: item.id, quantity: { value: 0, unit: item.unit } })
}
function save(submit: boolean, remove = false) {
  const { log, draft } = props
  const logs = draft.taskLogs.filter((l) => l.id !== log.id)
  if (!remove) logs.push({ ...log, description: log.description.trim() || log.title || '' })
  const media = draft.media.flatMap((m) =>
    m.taskId !== log.taskId ? [m] : remove ? [] : [{ ...m, location: log.location }],
  )
  emit('save', { ...draft, taskLogs: logs, media }, submit)
}
watch(
  () => state.value.check.blocked,
  (blocked) => {
    if (blocked && completed.value) completed.value = false
  },
  { immediate: true },
)
</script>
<template>
  <form class="grid grid-cols-1 gap-4" @submit.prevent="save(false)">
    <ExtraActivityFields v-if="extra && !exists" :log="log" :data="data" />
    <div v-else class="grid gap-1">
      <h3 class="font-bold">{{ fa(log.title ?? log.description) }}</h3>
      <span class="text-xs text-muted"
        >{{ place }} · <bdi dir="ltr">{{ fa(draft.date) }}</bdi></span
      >
    </div>
    <BaseInput
      v-if="log.source === 'extra'"
      v-model="log.justification"
      label="علت انجام فعالیت مازاد"
      required
    />
    <MaterialBalance :state="state" />
    <div class="grid grid-cols-2 items-end gap-3">
      <div class="grid gap-1 text-xs text-muted">
        مقدار کار امروز<BaseNumber v-model="log.quantity.value" label="مقدار کار امروز" blank-zero />
      </div>
      <BaseSelect v-if="extra && !log.wbsItemId" v-model="log.quantity.unit" label="واحد اندازه‌گیری" :options="options" />
      <span v-else class="pb-2">{{ log.quantity.unit }}</span>
    </div>
    <p v-if="state.limit" class="rounded bg-canvas p-3 text-xs" :class="state.over && 'text-danger'">
      کارکرد قبلی {{ fa(state.previous) }} · تجمعی {{ fa(state.total) }} از {{ fa(state.limit) }}
      {{ log.quantity.unit }} ({{ fa(state.percent) }}٪)
      <b v-if="state.over" class="block">مجموع کار از مقدار متره بیشتر است.</b>
    </p>
    <BaseToggle v-model="completed" :disabled="state.check.blocked" aria-label="تکمیل فعالیت">
      {{ completed ? 'تکمیل شده' : 'در حال اجرا' }}
      <small class="text-muted">{{ state.check.blocked ? 'تکمیل قفل است' : 'ثبت تکمیل' }}</small>
    </BaseToggle>
    <div class="grid grid-cols-2 gap-3">
      <BaseInput v-model="log.contractorName" label="پیمانکار" :disabled="!!task?.contractor" />
      <BaseInput v-model="log.trade" label="تخصص" />
      <div class="grid gap-1 text-xs text-muted">
        تعداد نیرو<BaseNumber v-model="log.workerCount" label="تعداد نیرو" integer />
      </div>
      <div class="grid gap-1 text-xs text-muted">
        ساعت کار<BaseNumber v-model="log.hoursWorked" label="ساعت کار" />
      </div>
    </div>
    <BaseInput v-model="log.description" label="شرح عملیات امروز" :placeholder="log.title" />
    <div class="grid gap-3 border-t pt-3">
      <b>مصرف واقعی مصالح</b>
      <div
        v-for="(m, i) in log.materialsConsumed"
        :key="m.itemId"
        class="flex items-center justify-between gap-2"
      >
        <span>{{ data.items.find((item) => item.id === m.itemId)?.name }} ({{ m.quantity.unit }})</span>
        <div class="max-w-28">
          <BaseNumber
            v-model="m.quantity.value"
            :label="'مصرف ' + (data.items.find((item) => item.id === m.itemId)?.name ?? '')"
            blank-zero
          />
        </div>
        <BaseButton
          v-if="!required.includes(m.itemId)"
          variant="ghost"
          aria-label="حذف مصالح"
          @click="log.materialsConsumed.splice(i, 1)"
          ><Trash2 :size="16"
        /></BaseButton>
      </div>
      <BaseSelect
        v-if="materials.length"
        :key="materials.length"
        model-value=""
        aria-label="افزودن مصالح"
        :options="[{ value: '', label: '＋ افزودن مصالح مصرفی' }, ...materials]"
        @update:model-value="addItem"
      />
    </div>
    <BaseInput v-model="log.notes" label="یادداشت برای مدیر اجرایی" />
    <ReportPhotos v-model="draft.media" v-model:busy="busy" :log="log" />
    <BaseButton
      v-if="exists"
      variant="ghost"
      class="text-danger!"
      :disabled="busy || pending"
      @click="save(false, true)"
      >حذف فعالیت از پیش‌نویس</BaseButton
    >
    <div class="sticky bottom-0 grid gap-2 border-t bg-card py-3">
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
      <span v-if="otherBlocked" class="text-xs text-danger">فعالیت دیگری در این گزارش قفل است.</span>
      <span v-else-if="state.check.blocked" class="text-xs text-danger">{{ state.check.reason }}</span>
      <BaseButton type="submit" variant="outline" :disabled="disabled">ذخیره پیش‌نویس</BaseButton>
      <BaseButton
        v-if="canSend"
        :disabled="disabled || state.check.blocked || otherBlocked"
        @click="save(true)"
        >ارسال کل گزارش جهت تأیید مدیر اجرایی</BaseButton
      >
    </div>
  </form>
</template>
