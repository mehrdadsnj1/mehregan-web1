<script setup lang="ts">
import { uuid } from '../../utils/crypto'
import { computed } from 'vue'
import { Plus, Trash2 } from 'lucide-vue-next'
import type { DailyReport, WorkerAttendance } from '../../types/dailyReport'
import type { DailyWorkspace } from '../../services/dailyReports'
import { fa, latinDigits } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseDrawer from '../ui/BaseDrawer.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import LocationFields from './LocationFields.vue'
const props = defineProps<{ data: DailyWorkspace; draft: DailyReport; pending: boolean; error: string }>()
defineEmits<{ save: [report: DailyReport]; close: [] }>()
const people = computed(() => props.data.people.filter((p) => !props.draft.engineerIds.includes(p.value)))
const workers = computed(() => props.draft.attendance.map((w) => ({ value: w.workerId, label: w.name })))
function worker() {
  props.draft.attendance.push({
    workerId: uuid(),
    name: '',
    arrivalTime: '07:00',
    departureTime: '16:00',
    leftEarly: false,
  })
}
function work() {
  props.draft.workerActivities.push({
    workerId: workers.value[0]?.value ?? '',
    description: '',
    quantity: { value: 0, unit: 'مترمربع' },
    location: { floorId: '', unitId: '', spaceId: '' },
  })
}
function early(w: WorkerAttendance, index: number) {
  const { name, workerId, arrivalTime, departureTime } = w
  const base = { name, workerId, arrivalTime, departureTime }
  props.draft.attendance[index] = w.leftEarly
    ? { ...base, leftEarly: false }
    : { ...base, leftEarly: true, reason: '' }
}
const sections = [
  { key: 'visits', title: 'بازدید' },
  { key: 'meetings', title: 'جلسه' },
] as const
const times = [
  { key: 'arrivalTime', label: 'ساعت ورود' },
  { key: 'departureTime', label: 'ساعت خروج' },
] as const
</script>
<template>
  <BaseDrawer title="جزئیات گزارش روزانه" :model-value="true" @update:model-value="$emit('close')">
    <form class="grid grid-cols-1 gap-4" @submit.prevent="$emit('save', draft)">
      <b>مهندسین حاضر</b>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-for="id in draft.engineerIds"
          :key="id"
          class="bg-surface!"
          variant="ghost"
          @click="draft.engineerIds = draft.engineerIds.filter((i) => i !== id)"
          >{{ data.people.find((p) => p.value === id)?.label }} ×</BaseButton
        >
      </div>
      <BaseSelect
        :key="people.length"
        model-value=""
        aria-label="افزودن مهندس"
        :options="[{ value: '', label: 'افزودن مهندس' }, ...people]"
        @update:model-value="$event && draft.engineerIds.push($event)"
      />
      <b class="border-t pt-3">حضور نیروهای کارگاه</b>
      <div v-for="(w, i) in draft.attendance" :key="w.workerId" class="grid gap-3 rounded-lg bg-canvas p-3">
        <div class="flex items-end justify-between gap-2">
          <BaseInput v-model="w.name" label="نام نیرو" />
          <BaseButton
            variant="ghost"
            aria-label="حذف نیرو"
            :disabled="draft.workerActivities.some((a) => a.workerId === w.workerId)"
            @click="draft.attendance.splice(i, 1)"
            ><Trash2 :size="16"
          /></BaseButton>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <BaseInput
            v-for="t in times"
            :key="t.key"
            :model-value="fa(w[t.key])"
            :label="t.label"
            placeholder="۰۷:۰۰"
            dir="ltr"
            @update:model-value="w[t.key] = latinDigits(String($event))"
          />
        </div>
        <BaseToggle :model-value="w.leftEarly" @update:model-value="early(w, i)">خروج زودهنگام</BaseToggle>
        <BaseInput v-if="w.leftEarly" v-model="w.reason" label="علت خروج زودهنگام" />
      </div>
      <BaseButton variant="outline" @click="worker"><Plus :size="16" />افزودن نیرو</BaseButton>
      <div v-for="(w, i) in draft.workerActivities" :key="i" class="grid gap-3 border-t pt-3">
        <BaseSelect v-model="w.workerId" label="فعالیت نیروی کارگاه" :options="workers" />
        <BaseInput v-model="w.description" label="شرح کار" />
        <LocationFields v-model="w.location" :places="data.places" />
        <div class="grid grid-cols-2 gap-2">
          <span class="grid gap-1"
            >مقدار<BaseNumber v-model="w.quantity.value" label="مقدار کار نیرو" blank-zero
          /></span>
          <BaseInput v-model="w.quantity.unit" label="واحد اندازه‌گیری" />
        </div>
        <BaseButton variant="ghost" @click="draft.workerActivities.splice(i, 1)">حذف کار نیرو</BaseButton>
      </div>
      <BaseButton variant="outline" :disabled="!workers.length" @click="work">افزودن فعالیت نیرو</BaseButton>
      <div v-for="s in sections" :key="s.key" class="grid gap-2 border-t pt-3">
        <div v-for="(_, i) in draft[s.key]" :key="i" class="flex items-end gap-3">
          <BaseInput v-model="draft[s.key][i]" :label="s.title" required />
          <BaseButton variant="ghost" :aria-label="'حذف ' + s.title" @click="draft[s.key].splice(i, 1)"
            ><Trash2 :size="16"
          /></BaseButton>
        </div>
        <BaseButton variant="outline" @click="draft[s.key].push('')"
          ><Plus :size="16" />ثبت {{ s.title }}</BaseButton
        >
      </div>
      <div class="flex justify-between gap-2 border-t pt-3">
        <b>موانع اجرایی</b>
        <BaseToggle
          :model-value="draft.issues.none"
          @update:model-value="draft.issues = $event ? { none: true } : { none: false, items: [''] }"
          >موردی ندارد</BaseToggle
        >
      </div>
      <template v-if="!draft.issues.none">
        <BaseInput
          v-for="(_, i) in draft.issues.items"
          :key="i"
          v-model="draft.issues.items[i]"
          label="شرح مانع"
          required
        />
        <BaseButton variant="outline" @click="draft.issues.items.push('')">افزودن مانع</BaseButton>
      </template>
      <span v-if="error" role="alert" class="text-danger">{{ error }}</span>
      <BaseButton type="submit" :disabled="pending">ذخیره پیش‌نویس</BaseButton>
    </form>
  </BaseDrawer>
</template>
