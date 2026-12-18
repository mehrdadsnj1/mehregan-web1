<script setup lang="ts">
import { computed } from 'vue'
import { CalendarRange, ChartGantt, CheckCircle2, Flag } from 'lucide-vue-next'
import type { Wizard } from '../../composables/useProjectWizard'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{ wizard: Wizard }>()
const { draft, preview, published, auth } = props.wizard
const plan = computed(() => preview.value.plan)
const metrics = computed(() => [
  { label: 'فعالیت‌های تولیدشده', value: plan.value?.tasks.length },
  { label: 'مدت پروژه (روز کاری)', value: plan.value?.durationDays },
  { label: 'فعالیت‌های بحرانی', value: plan.value?.critical },
])
</script>
<template>
  <BaseCard>
    <template #header
      ><span class="flex items-center gap-2"
        ><CalendarRange :size="18" class="text-primary" />پیش‌نمایش زمان‌بندی و ثبت پروژه</span
      ></template
    >
    <p v-if="preview.error" role="alert" class="text-danger">{{ preview.error }}</p>
    <div v-if="plan" class="grid gap-5">
      <div
        v-if="published"
        class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-success/10 p-4"
      >
        <span class="flex items-center gap-2 font-bold text-success"
          ><CheckCircle2 :size="18" />پروژه ثبت و فعال شد.</span
        >
        <BaseButton v-if="auth.can('gantt.read')" @click="$router.push('/gantt')"
          ><ChartGantt :size="16" />مشاهده گانت پروژه</BaseButton
        >
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <h3 class="font-bold">{{ draft.name }}</h3>
        <StatusBadge variant="neutral">{{ fa(draft.code) }}</StatusBadge>
        <span class="ms-auto text-muted"
          >از <bdi dir="ltr">{{ fa(draft.startDate) }}</bdi> تا
          <bdi dir="ltr">{{ fa(plan.finish) }}</bdi></span
        >
      </div>
      <div class="grid gap-3 sm:grid-cols-3">
        <div v-for="metric in metrics" :key="metric.label" class="grid gap-2 rounded-lg border bg-canvas p-4">
          <span class="text-sm text-muted">{{ metric.label }}</span>
          <strong class="text-2xl text-primary">{{ fa(metric.value ?? 0) }}</strong>
        </div>
      </div>
      <h3 class="flex items-center gap-2 font-bold"><Flag :size="16" class="text-accent" />نقاط عطف پروژه</h3>
      <div class="max-h-80 overflow-y-auto rounded-lg border">
        <div
          v-for="m in plan.milestones"
          :key="m.id"
          class="grid grid-cols-2 items-center gap-2 border-b p-3 last:border-0 sm:grid-cols-[1fr_2fr_1fr]"
        >
          <span>پایان {{ m.label }}</span>
          <div class="hidden h-2 rounded-full bg-surface sm:block">
            <div
              class="h-full rounded-full bg-primary"
              :style="{ width: (m.day / plan.durationDays) * 100 + '%' }"
            />
          </div>
          <div class="text-end">
            <bdi dir="ltr">{{ fa(m.date) }}</bdi
            ><small class="ms-2 text-muted">روز {{ fa(m.day) }}</small>
          </div>
        </div>
      </div>
    </div>
  </BaseCard>
</template>
