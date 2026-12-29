<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useGantt } from '../composables/useGantt'
import { fa } from '../utils/persian'
import { newTaskId } from '../engines/gantt'
import { rowHeight, rowMetrics, verticalWindow } from '../engines/ganttLayout'
import GanttPan from '../components/gantt/GanttPan.vue'
import GanttToolbar from '../components/gantt/GanttToolbar.vue'
import GanttTimeline from '../components/gantt/GanttTimeline.vue'
import GanttTaskTable from '../components/gantt/GanttTaskTable.vue'
import TaskInspector from '../components/gantt/TaskInspector.vue'
import OptimizerPanel from '../components/gantt/OptimizerPanel.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import BaseButton from '../components/ui/BaseButton.vue'
import BaseModal from '../components/ui/BaseModal.vue'

const {
  auth,
  session,
  loadError,
  plan,
  filters,
  zoom,
  compare,
  rows,
  list,
  savedList,
  toggleGroup,
  select,
  selected,
  item,
  optimizing,
  publishing,
  preview,
  closePanel,
  commit,
  error,
  pending,
} = useGantt()
const scroller = ref<HTMLElement>()
const scrollTop = ref(0)
const viewportHeight = ref(680)
let scrollRaf = 0
let scrollerObserver: ResizeObserver | undefined
const locked = computed(() => optimizing.value || pending.value)
const metrics = computed(() => rowMetrics(rows.value))
const vWindow = computed(() => verticalWindow(metrics.value, scrollTop.value, viewportHeight.value))
// A milestone at the exclusive end of the last activity still needs a calendar tick.
const displayDays = computed(() =>
  plan.value?.schedule.reduce((days, t) => Math.max(days, t.es + 1), plan.value.durationDays) ?? 0,
)
const hasMilestones = computed(() => plan.value?.tasks.some((t) => t.isMilestone))
function pan(selector: string, step: number) {
  const pane = scroller.value?.querySelector(selector)
  if (pane) pane.scrollBy({ left: -step * pane.clientWidth * 0.75, behavior: 'smooth' })
}
function onScroll(event: Event) {
  const top = (event.currentTarget as HTMLElement).scrollTop
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    scrollTop.value = scroller.value ? scroller.value.scrollTop : top
  })
}
watch(
  scroller,
  (el) => {
    scrollerObserver?.disconnect()
    if (!el) return
    viewportHeight.value = Math.max(0, Math.floor(el.clientHeight - rowHeight)) || 680
    scrollerObserver = new ResizeObserver(([entry]) => {
      if (entry) viewportHeight.value = Math.max(0, Math.floor(entry.contentRect.height - rowHeight)) || 680
    })
    scrollerObserver.observe(el)
  },
  { flush: 'post' },
)
onUnmounted(() => {
  scrollerObserver?.disconnect()
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
})
watch(
  [filters, () => session.value?.project.id],
  () => {
    scrollTop.value = 0
    scroller.value?.scrollTo({ top: 0 })
  },
  { deep: true },
)
watch(
  preview,
  (result) => {
    if (!result || !scroller.value) return
    const index = rows.value.findIndex((row) => 'task' in row && row.changed)
    if (index >= 0) {
      const target = metrics.value.offsets[Math.max(0, index - 2)] ?? 0
      scroller.value.scrollTop = target
      scrollTop.value = target
    }
  },
  { flush: 'post' },
)
function toggleOptimizer() {
  if (optimizing.value) closePanel()
  else optimizing.value = true
}
</script>
<template>
  <EmptyState v-if="loadError" :title="loadError.message" />
  <div
    v-else-if="session && plan"
    class="grid min-w-0 grid-cols-1 gap-4 pb-10 tabular-nums"
    @keydown.esc="!selected && closePanel()"
  >
    <GanttToolbar
      v-model:filters="filters"
      v-model:zoom="zoom"
      v-model:compare="compare"
      :project="session.project"
      :plan="plan"
      :list="list"
      :locked="locked"
      :optimizing="optimizing"
      :preview="!!preview"
      @create="select(newTaskId)"
      @optimize="toggleOptimizer"
      @publish="publishing = true"
    />
    <section class="min-w-0 overflow-hidden rounded-lg border bg-card">
      <div
        v-if="rows.length"
        ref="scroller"
        class="gantt-scroll overflow-y-auto"
        :class="{ compact: optimizing }"
        tabindex="0"
        aria-label="برنامه زمان‌بندی"
        @scroll.passive="onScroll"
      >
        <div :style="{ height: metrics.totalHeight + rowHeight + 16 + 'px' }">
          <div class="sticky top-0 grid h-[min(100%,var(--viewport))] grid-cols-[42%_58%]">
            <GanttTaskTable
              :rows="rows"
              :metrics="metrics"
              :v-window="vWindow"
              :scroll-top="scrollTop"
              :editable="auth.can('gantt.update') && !locked"
              :selected="selected"
              :limit="session.project.execution?.maxCrews ?? 1"
              @toggle="toggleGroup"
              @select="select"
              @crew="(id, crews) => commit({ kind: 'update', id, input: { crews } })"
            />
            <GanttTimeline
              :rows="rows"
              :metrics="metrics"
              :v-window="vWindow"
              :scroll-top="scrollTop"
              :project="session.project"
              :today="session.today"
              :duration="displayDays"
              :links="plan.dependencies"
              :zoom="zoom"
              :compare="compare"
              :selected="selected"
              @select="select"
            />
          </div>
        </div>
      </div>
      <EmptyState v-else title="فعالیتی با این مشخصات پیدا نشد." />
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-4 py-2.5 text-xs text-muted">
        <GanttPan label="ستون" @move="pan('.gantt-table', $event)" />
        <GanttPan label="بازه" @move="pan('.gantt-timeline', $event)" />
        <span><i class="bg-danger" />مسیر بحرانی</span><span><i class="bg-primary" />عادی</span>
        <span><i class="bg-success" />تکمیل‌شده</span>
        <span v-if="hasMilestones"><i class="size-2! rotate-45 bg-ink" />نقطه عطف</span>
        <span v-if="session.project.baseline && compare"><i class="bg-accent" />مبنا</span>
        <span class="ms-auto">امروز {{ fa(session.today) }}</span>
      </div>
    </section>
    <TaskInspector
      v-if="selected"
      :key="selected"
      :project="session.project"
      :list="list"
      :item="item"
      :dependencies="plan.dependencies"
      :locked="locked"
      :error="error"
      @close="select('')"
      @save="commit"
    />
    <OptimizerPanel
      v-if="optimizing"
      :version="session.version"
      :list="savedList"
      :duration="session.plan.durationDays"
      :target="session.project.targetDurationDays"
      :site-limit="session.project.execution?.maxCrews ?? 1"
      :previewing="!!preview"
      :busy="pending"
      @preview="preview = $event"
      @close="closePanel"
      @apply="commit({ kind: 'optimize', target: $event })"
    />
    <BaseModal v-model="publishing" title="ابلاغ برنامه زمان‌بندی">
      <p class="leading-7">
        برنامه {{ fa(plan.durationDays) }} روزه تا {{ fa(plan.finish) }} به عنوان نسخه
        {{ fa((session.project.baseline?.version ?? 0) + 1) }} مبنا برای واحدهای پروژه ابلاغ شود؟
      </p>
      <div class="mt-5 flex gap-2">
        <BaseButton :disabled="pending" @click="commit('publish')">تأیید و ابلاغ</BaseButton>
        <BaseButton variant="ghost" @click="publishing = false">انصراف</BaseButton>
      </div>
    </BaseModal>
  </div>
</template>
<style scoped>
.gantt-scroll {
  --viewport: clamp(318px, calc(100dvh - 380px), 680px);
  max-block-size: var(--viewport);
}
.compact {
  --viewport: clamp(240px, 36dvh, 370px);
}
i {
  display: inline-block;
  inline-size: 0.8rem;
  block-size: 0.5rem;
  border-radius: 2px;
  margin-inline-end: 0.4rem;
}
</style>
