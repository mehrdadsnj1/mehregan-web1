<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Plus, Send, Sparkles } from 'lucide-vue-next'
import { useAuth } from '../../stores/auth'
import { fa } from '../../utils/persian'
import { projectFloors, floorLabel, zooms, type GanttFilters, type Activity } from '../../engines/ganttLayout'
import type { Project } from '../../types/project'
import type { GanttPlan } from '../../engines/gantt'
import BaseButton from '../ui/BaseButton.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const filters = defineModel<GanttFilters>('filters', { required: true })
const zoom = defineModel<string>('zoom', { required: true })
const compare = defineModel<boolean>('compare', { required: true })
const props = defineProps<{
  project: Project
  plan: GanttPlan
  list: Activity[]
  locked: boolean
  preview: boolean
  optimizing: boolean
}>()
defineEmits<{ create: []; optimize: []; publish: [] }>()
const auth = useAuth()
const floors = computed(() => [
  { label: 'همه طبقات', value: '' },
  ...projectFloors(props.project).map((f) => ({ label: floorLabel(f), value: f.id })),
])
const specialties = computed(() => [
  { label: 'همه رشته‌ها و تخصص‌ها', value: '' },
  ...Array.from(new Set(props.list.flatMap((a) => [a.discipline, a.specialty]).filter(Boolean)), (value) => ({
    value,
    label: fa(value),
  })),
])
const dirty = computed(
  () => props.project.baseline && props.project.baseline.revision !== (props.project.scheduleRevision ?? 0),
)
const queryDraft = ref(filters.value.query)
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => filters.value.query,
  (value) => {
    if (value !== queryDraft.value) queryDraft.value = value
  },
)
function updateQuery(raw: string | number | undefined) {
  const value = String(raw ?? '')
  queryDraft.value = value
  if (searchTimer) {
    clearTimeout(searchTimer)
    searchTimer = undefined
  }
  if (!value) {
    filters.value.query = ''
    return
  }
  searchTimer = setTimeout(() => {
    searchTimer = undefined
    filters.value.query = value
  }, 150)
}
onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>
<template>
  <section class="grid gap-3 rounded-lg border bg-card p-4">
    <div class="flex flex-wrap items-center gap-x-5 gap-y-2 border-b pb-3 text-xs text-muted">
      <h2 class="text-base font-bold text-ink">{{ fa(project.name) }}</h2>
      <StatusBadge v-if="project.baseline" variant="success"
        >ابلاغ‌شده · نسخه {{ fa(project.baseline.version) }}</StatusBadge
      >
      <StatusBadge v-else variant="gold">پیش‌نویس</StatusBadge>
      <StatusBadge v-if="preview" variant="gold">پیش‌نمایش بهینه‌سازی</StatusBadge>
      <span class="sm:ms-auto"
        >مدت پروژه <strong>{{ fa(plan.durationDays) }} روز کاری</strong></span
      >
      <span
        >پایان پیش‌بینی‌شده <strong>{{ fa(plan.finish) }}</strong></span
      >
      <span
        >فعالیت بحرانی <strong class="text-danger!">{{ fa(plan.critical) }}</strong></span
      >
    </div>
    <div class="flex flex-wrap items-center gap-2.5">
      <BaseInput
        :model-value="queryDraft"
        type="search"
        aria-label="جستجوی فعالیت"
        placeholder="جستجوی فعالیت یا واحد"
        class="min-w-0"
        @update:model-value="updateQuery"
      />
      <BaseSelect v-model="filters.floor" aria-label="طبقه" :options="floors" />
      <BaseSelect v-model="filters.specialty" aria-label="تخصص یا رشته" :options="specialties" />
      <BaseToggle v-model="filters.critical" class="text-xs">فقط مسیر بحرانی</BaseToggle>
      <BaseToggle v-if="project.baseline" v-model="compare" class="text-xs">نمایش مبنا</BaseToggle>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <div class="zoom me-auto text-xs"><BaseTabs v-model="zoom" :tabs="zooms" /></div>
      <BaseButton
        v-if="auth.can('gantt.create')"
        variant="outline"
        :disabled="locked"
        @click="$emit('create')"
        ><Plus :size="15" />افزودن فعالیت دستی</BaseButton
      >
      <BaseButton
        v-if="auth.can('gantt.update')"
        variant="accent"
        :aria-expanded="optimizing"
        @click="$emit('optimize')"
        ><Sparkles :size="16" />بهینه‌ساز مسیر بحرانی</BaseButton
      >
      <StatusBadge v-if="dirty" variant="warning">تغییرات ابلاغ‌نشده</StatusBadge>
      <BaseButton
        v-if="auth.can('gantt.approve')"
        :disabled="locked || !list.length"
        @click="$emit('publish')"
        ><Send :size="15" />ابلاغ برنامه زمان‌بندی</BaseButton
      >
    </div>
  </section>
</template>
<style scoped>
strong {
  color: var(--color-ink);
  font-size: 0.875rem;
  margin-inline-start: 0.35rem;
}
.zoom :deep(div) {
  gap: 0;
  background: var(--color-canvas);
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  padding: 2px;
}
.zoom :deep(button) {
  border: 0;
  border-radius: 0.375rem;
  padding: 0.45rem 0.8rem;
}
.zoom :deep([aria-pressed='true']) {
  color: white;
  background: var(--color-primary);
}
</style>
