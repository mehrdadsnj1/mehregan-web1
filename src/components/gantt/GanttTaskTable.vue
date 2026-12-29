<script setup lang="ts">
import { computed } from 'vue'
import { ChevronDown, ChevronLeft, Diamond } from 'lucide-vue-next'
import type { GanttRow, RowMetrics, VerticalWindow } from '../../engines/ganttLayout'
import { fa } from '../../utils/persian'
import InlineCrew from './InlineCrew.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{
  rows: GanttRow[]
  metrics: RowMetrics
  vWindow: VerticalWindow
  scrollTop: number
  editable: boolean
  selected: string
  limit: number
}>()
defineEmits<{ select: [id: string]; toggle: [id: string]; crew: [id: string, crews: number] }>()
const visibleRows = computed(() => props.rows.slice(props.vWindow.start, props.vWindow.end))
const translateStyle = computed(() => ({
  transform: `translate3d(0, ${props.vWindow.offsetY - props.scrollTop}px, 0)`,
  willChange: 'transform',
}))
</script>
<template>
  <div class="gantt-table h-full overflow-x-auto overflow-y-hidden border-e" aria-label="جدول فعالیت‌ها">
    <div class="h-full min-w-max text-center text-xs">
      <div class="task-grid h-11 border-b bg-canvas font-medium text-muted">
        <span class="ps-4 text-start">فعالیت / فضا</span><span>مدت</span><span>تعداد اکیپ</span>
        <span>شروع</span><span>پایان</span><span>شناوری</span><span>بحرانی</span>
      </div>
      <div class="h-[calc(100%-44px)] overflow-clip">
        <div :style="translateStyle">
          <div
            v-for="(r, idx) in visibleRows"
            :key="r.id"
            class="border-b"
            :style="{ height: metrics.heights[vWindow.start + idx] + 'px' }"
          >
            <div
              v-if="'task' in r"
              :data-task="r.id"
              :data-catalog-code="r.task.catalogWbsCode"
              class="task-grid h-full cursor-pointer hover:bg-canvas"
              :class="{ 'bg-surface': selected === r.id || r.changed }"
              @click="$emit('select', r.id)"
            >
              <button
                class="flex min-w-0 items-center gap-1.5 ps-4 text-start"
                :title="r.label"
                @click.stop="$emit('select', r.id)"
              >
                <Diamond
                  v-if="r.task.isMilestone"
                  :size="12"
                  class="shrink-0 fill-current"
                  :class="r.timing.isCritical ? 'text-danger' : 'text-primary'"
                  aria-label="نقطه عطف"
                />
                <span v-else-if="r.timing.isCritical" class="size-2 shrink-0 rounded-full bg-danger" />
                <span v-if="r.code && !r.task.catalogWbsCode" class="text-[11px] text-muted">{{ r.code }}</span>
                <span class="grid min-w-0 text-start">
                  <span class="truncate font-medium">{{ fa(r.task.name) }}</span>
                  <span class="truncate text-[10px] text-muted">
                    <bdi v-if="r.task.catalogWbsCode" dir="ltr" class="me-1">{{ r.code }}</bdi>
                    {{ r.space }}
                  </span>
                </span>
                <StatusBadge v-if="r.task.source === 'manual'" variant="gold">دستی</StatusBadge>
              </button>
              <span>{{ fa(r.timing.durationDays) }} روز</span>
              <span v-if="r.task.isMilestone">—</span>
              <InlineCrew
                v-else-if="editable"
                :crews="r.task.crews"
                :label="r.label"
                :limit="Math.min(limit, r.task.maxCrews)"
                @save="$emit('crew', r.id, $event)"
              />
              <span v-else>{{ fa(r.task.crews) }}</span>
              <span>{{ fa(r.timing.startDate) }}</span><span>{{ fa(r.timing.finishDate) }}</span>
              <span>{{ fa(r.timing.totalFloat) }}</span><span
                :class="{ 'text-danger': r.timing.isCritical }"
                >{{ r.timing.isCritical ? 'بله' : 'خیر' }}</span
              >
            </div>
            <button
              v-else
              class="task-grid h-full w-full bg-canvas font-bold"
              :aria-expanded="!r.collapsed"
              @click="$emit('toggle', r.id)"
            >
              <span class="flex items-center gap-2" :class="r.level === 'unit' ? 'ps-6 text-muted' : 'ps-3'">
                <component :is="r.collapsed ? ChevronLeft : ChevronDown" :size="14" />{{ r.title }}
              </span>
              <span>{{ fa(r.timing.durationDays) }} روز</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.task-grid {
  display: grid;
  grid-template-columns: minmax(195px, 1fr) 58px 75px 87px 87px 60px 56px;
  align-items: center;
}
</style>
