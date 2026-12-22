<script setup lang="ts">
import { ArrowLeft, Flag, LockKeyhole, Route } from 'lucide-vue-next'
import type { DashboardMetrics } from '../../engines/dashboardMetrics'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import EmptyState from '../ui/EmptyState.vue'
import StatusBadge from '../ui/StatusBadge.vue'

defineProps<{ schedule: NonNullable<DashboardMetrics['schedule']>; projectId: string }>()
</script>
<template>
  <BaseCard>
    <template #header>
      <h2 class="flex items-center gap-2">
        <Route :size="18" class="text-primary" />مسیر بحرانی و نقاط عطف نزدیک
      </h2>
      <RouterLink to="/gantt" class="flex items-center gap-1 text-xs text-primary"
        >گانت <ArrowLeft :size="15"
      /></RouterLink>
    </template>
    <div class="-mt-3 divide-y">
      <RouterLink
        v-for="task in schedule.urgent.slice(0, 3)"
        :key="task.id"
        :to="{ name: 'gantt', query: { fromDashboard: projectId, task: task.id } }"
        class="grid gap-2 rounded-md px-1 py-3 hover:bg-canvas"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <strong class="text-[13px]"
            >{{ fa(task.name) }} · {{ task.floor
            }}<template v-if="task.unit"> · {{ fa(task.unit) }}</template></strong
          >
          <StatusBadge v-if="task.blocked" variant="warning"><LockKeyhole :size="12" />قفل انبار</StatusBadge>
        </div>
        <div class="flex flex-wrap justify-between gap-1 text-xs leading-5 text-muted">
          <span
            ><bdi dir="ltr">{{ fa(task.start) }}</bdi> تا <bdi dir="ltr">{{ fa(task.finish) }}</bdi></span
          >
          <span>{{ fa(task.crews) }} اکیپ · شناوری {{ fa(task.float ?? '—') }} روز</span>
        </div>
      </RouterLink>
    </div>
    <EmptyState v-if="!schedule.urgent.length" class="py-4!" title="فعالیت بحرانی باز وجود ندارد" />
    <div v-if="schedule.milestones.length" class="mt-3 grid gap-2 rounded-lg bg-canvas p-3 text-xs">
      <strong class="mb-1 flex items-center gap-2"
        ><Flag :size="14" class="text-primary" />نزدیک‌ترین نقاط عطف</strong
      >
      <RouterLink
        v-for="floor in schedule.milestones.slice(0, 3)"
        :key="floor.id"
        :to="{ name: 'gantt', query: { fromDashboard: projectId, floor: floor.id } }"
        class="flex justify-between gap-2 py-1 text-muted hover:text-primary"
      >
        <span>پایان {{ floor.label }}</span
        ><bdi dir="ltr">{{ fa(floor.finish) }}</bdi>
      </RouterLink>
    </div>
  </BaseCard>
</template>
