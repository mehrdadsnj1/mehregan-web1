<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, onMounted, ref, watch } from 'vue'
import { Sparkles, X } from 'lucide-vue-next'
import { fa } from '../../utils/persian'
import { previewOptimization } from '../../services/adapters'
import { useAuth } from '../../stores/auth'
import type { Activity } from '../../engines/ganttLayout'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import DataTable from '../ui/DataTable.vue'
const props = defineProps<{
  version: string
  duration: number
  siteLimit: number
  target: number | undefined
  list: Activity[]
  previewing: boolean
  busy: boolean
}>()
const emit = defineEmits<{
  close: []
  apply: [target: number]
  preview: [result: Awaited<ReturnType<typeof previewOptimization>> | undefined]
}>()
const auth = useAuth()
const target = ref(
  props.target && props.target < props.duration
    ? props.target
    : Math.max(1, Math.floor(props.duration * 0.8)),
)
const heading = ref<HTMLElement>()
onMounted(() => heading.value?.closest('section')?.scrollIntoView({ block: 'nearest' }))
watch(target, () => emit('preview', undefined))
const valid = computed(() => Number.isSafeInteger(target.value) && target.value >= 1 && target.value < props.duration)
const { data: result, error } = useQuery({
  queryKey: computed(() => ['mehregan', 'optimizer', auth.actor, props.version, target.value]),
  queryFn: () => previewOptimization(auth.actor, props.version, target.value),
  enabled: valid,
  retry: false,
})
const failure = computed(() => valid.value ? error.value?.message : 'هدف باید عددی صحیح و مثبت و کمتر از مدت فعلی باشد.')
const columns = [
  { key: 'name', label: 'فعالیت' },
  { key: 'crews', label: 'اکیپ فعلی ← پیشنهادی' },
  { key: 'cap', label: 'حداکثر ظرفیت کارگاه' },
  { key: 'days', label: 'کاهش مدت' },
] as const
const rows = computed(() => {
  const byId = new Map(props.list.map((a) => [a.id, a]))
  return (
    result.value?.adjustments.map((a) => {
      const item = byId.get(a.taskId)!
      return {
        id: a.taskId,
        name: item.label,
        crews: fa(item.task.crews) + ' ← ' + fa(a.suggestedCrews),
        cap: fa(Math.min(item.task.maxCrews, props.siteLimit)),
        days: fa(a.daysSaved) + ' روز',
      }
    }) ?? []
  )
})
</script>
<template>
  <BaseCard class="border-accent/70">
    <template #header>
      <span ref="heading" class="flex items-center gap-2"
        ><Sparkles :size="17" class="text-accent" />بهینه‌ساز مسیر بحرانی</span
      >
      <BaseButton variant="ghost" aria-label="بستن بهینه‌ساز" @click="emit('close')"
        ><X :size="16"
      /></BaseButton>
    </template>
    <div class="flex flex-wrap items-center gap-4 text-sm">
      <div class="flex items-center gap-2">
        <span>مدت هدف (روز کاری)</span>
        <div class="w-24"><BaseNumber v-model="target" label="مدت هدف" integer /></div>
      </div>
      <span
        >فعلی <b>{{ fa(duration) }} روز</b></span
      >
      <span
        >سقف هم‌زمان کارگاه <b>{{ fa(siteLimit) }} اکیپ</b></span
      >
      <template v-if="result">
        <span
          >شبیه‌سازی <b>{{ fa(result.simulatedDurationDays) }} روز</b></span
        >
        <b class="text-success">{{ fa(duration - result.simulatedDurationDays) }} روز کاهش</b>
      </template>
    </div>
    <p v-if="failure" class="mt-3 text-danger">{{ failure }}</p>
    <p v-if="result && !result.targetMet" class="mt-3 rounded bg-warning/10 p-2 text-sm" role="status">
      با توجه به سقف اکیپ‌ها، ظرفیت کارگاه و محدودیت‌های برنامه، هدف دست‌یافتنی نیست. بهترین مدت محاسبه‌شده
      {{ fa(result.simulatedDurationDays) }} روز کاری است.
    </p>
    <div v-if="rows.length" class="mt-3 max-h-44 overflow-auto rounded border">
      <DataTable :columns="columns" :rows="rows" />
    </div>
    <div class="mt-4 flex flex-wrap gap-2">
      <BaseButton
        variant="outline"
        :disabled="!rows.length || busy"
        :aria-pressed="previewing"
        @click="emit('preview', previewing ? undefined : result)"
        >{{ previewing ? 'پایان پیش‌نمایش' : 'پیش‌نمایش روی گانت' }}</BaseButton
      >
      <BaseButton :disabled="!rows.length || busy" @click="emit('apply', target)"
        >اعمال بهینه‌سازی</BaseButton
      >
      <BaseButton variant="ghost" @click="emit('close')">انصراف</BaseButton>
    </div>
  </BaseCard>
</template>
