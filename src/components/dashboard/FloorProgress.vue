<script setup lang="ts">
import { ref } from 'vue'
import { ChevronLeft, Layers3 } from 'lucide-vue-next'
import type { DashboardMetrics } from '../../engines/dashboardMetrics'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import { percent } from './format'

type Floor = NonNullable<DashboardMetrics['schedule']>['floors'][number]
defineProps<{ floors: Floor[]; projectId: string }>()
const hover = ref<Floor>()
</script>
<template>
  <BaseCard>
    <template #header>
      <h2 class="flex items-center gap-2">
        <Layers3 :size="18" class="text-primary" />پیشرفت به تفکیک طبقات
      </h2>
    </template>
    <div class="flex gap-4 text-xs text-muted">
      <span class="flex items-center gap-1.5"><i class="bg-primary" />واقعی</span>
      <span class="flex items-center gap-1.5"><i class="bg-accent" />برنامه</span>
    </div>
    <div class="mt-2 max-h-72 overflow-y-auto">
      <template v-for="floor in floors" :key="floor.id">
        <RouterLink
          v-if="floor.progress"
          :to="{ name: 'gantt', query: { fromDashboard: projectId, floor: floor.id } }"
          class="grid grid-cols-[minmax(4rem,20%)_1fr_auto] items-center gap-3 rounded-md px-2 py-2.5 hover:bg-canvas focus-visible:bg-canvas focus-visible:-outline-offset-2"
          @mouseenter="hover = floor"
          @mouseleave="hover = undefined"
          @focus="hover = floor"
          @blur="hover = undefined"
        >
          <strong class="text-xs">{{ floor.label }}</strong>
          <span class="grid grid-cols-[1fr_3rem] items-center gap-x-3 gap-y-1 text-end text-xs">
            <span class="track"
              ><span class="bg-primary" :style="{ width: floor.progress.actual + '%' }"
            /></span>
            <b class="text-primary"><span class="sr-only">واقعی</span>{{ percent(floor.progress.actual) }}</b>
            <span class="track"
              ><span class="bg-accent" :style="{ width: floor.progress.planned + '%' }"
            /></span>
            <span class="text-muted"
              ><span class="sr-only">برنامه</span>{{ percent(floor.progress.planned) }}</span
            >
          </span>
          <ChevronLeft :size="15" class="text-muted" />
        </RouterLink>
        <p v-else class="py-3 text-xs text-muted">{{ floor.label }} · بدون فعالیت مدت‌دار</p>
      </template>
    </div>
    <div class="mt-2 border-t pt-3 text-xs text-muted">
      <template v-if="hover"
        >{{ hover.label }} · {{ fa(hover.count) }} فعالیت · {{ fa(hover.remaining) }} فعالیت
        باقی‌مانده</template
      >
      <template v-else>برای دیدن فعالیت‌ها در گانت، طبقه را انتخاب کنید.</template>
    </div>
  </BaseCard>
</template>
<style scoped>
@reference "../../style.css";
i {
  @apply size-2.5 rounded-sm;
}
.track {
  @apply block h-2 rounded-sm bg-canvas ring-1 ring-border/40;
}
.track > span {
  @apply block h-full rounded-sm;
}
</style>
