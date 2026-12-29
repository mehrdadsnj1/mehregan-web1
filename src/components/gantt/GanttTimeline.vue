<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useId, watch } from 'vue'
import type { Project, JalaliDate, TaskDependency } from '../../types/project'
import {
  rowHeight,
  timeScale,
  barLayout,
  horizontalWindow,
  type GanttRow,
  type Activity,
  type RowMetrics,
  type VerticalWindow,
} from '../../engines/ganttLayout'
import GanttBars from './GanttBars.vue'
import GanttDependencies from './GanttDependencies.vue'
import GanttTooltip from './GanttTooltip.vue'

const props = defineProps<{
  rows: GanttRow[]
  metrics: RowMetrics
  vWindow: VerticalWindow
  scrollTop: number
  project: Project
  today: JalaliDate
  zoom: string
  compare: boolean
  duration: number
  links: readonly TaskDependency[]
  selected: string
}>()
defineEmits<{ select: [id: string] }>()
const pane = ref<HTMLElement>()
const width = ref(0)
const scrollLeft = ref(0)
const gridPatternId = useId()
let observer: ResizeObserver
let hScrollRaf = 0
const scale = computed(() =>
  timeScale(props.project, props.duration, props.zoom, width.value, props.today, props.compare),
)
const hWindow = computed(() => horizontalWindow(scrollLeft.value, width.value, scale.value.size))
const bars = computed(() => barLayout(props.rows, scale.value, props.metrics))
const visibleBars = computed(() => bars.value.slice(props.vWindow.start, props.vWindow.end))
const visibleBands = computed(() =>
  scale.value.bands.filter((t) => t.x + t.width >= hWindow.value.minX && t.x <= hWindow.value.maxX),
)
const visibleTicks = computed(() =>
  scale.value.ticks.filter((t) => t.x + t.width >= hWindow.value.minX && t.x <= hWindow.value.maxX),
)
const svgHeight = computed(() => Math.max(1, props.vWindow.visibleHeight))
const viewportBounds = computed(() => ({
  minX: hWindow.value.minX,
  maxX: hWindow.value.maxX,
  minY: props.vWindow.offsetY,
  maxY: props.vWindow.offsetY + svgHeight.value,
}))
const showToday = computed(
  () =>
    scale.value.today !== undefined &&
    scale.value.today >= hWindow.value.minX &&
    scale.value.today <= hWindow.value.maxX,
)
function onHorizontalScroll() {
  if (tip.value) tip.value = undefined
  if (hScrollRaf) return
  hScrollRaf = requestAnimationFrame(() => {
    hScrollRaf = 0
    if (pane.value) scrollLeft.value = pane.value.scrollLeft
  })
}
const tip = shallowRef<{ item: Activity; x: number; y: number }>()
function hover(e: MouseEvent | FocusEvent, item: Activity) {
  const box = (e.currentTarget as SVGElement).getBoundingClientRect()
  const x = e instanceof MouseEvent ? e.clientX : box.x + box.width / 2
  tip.value = {
    item,
    x: Math.max(8, Math.min(innerWidth - 264, innerWidth - x - 128)),
    y: box.y > 190 ? box.y - 180 : box.bottom + 8,
  }
}
function hide() {
  if (tip.value) tip.value = undefined
}
watch(bars, hide)
watch(
  () => props.rows.find((r) => 'task' in r && r.changed)?.id,
  (id) => {
    if (!id || !pane.value) return
    const b = bars.value.find((b) => b.row.id === id)
    if (b) {
      const target = (b.start + b.finish + width.value) / 2 - scale.value.size
      pane.value.scrollLeft = target
      scrollLeft.value = pane.value.scrollLeft
    }
  },
  { flush: 'post' },
)
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = Math.floor(entry.contentRect.width)
  })
  observer.observe(pane.value!)
  window.addEventListener('scroll', hide, true)
})
onUnmounted(() => {
  observer.disconnect()
  if (hScrollRaf) cancelAnimationFrame(hScrollRaf)
  window.removeEventListener('scroll', hide, true)
})
</script>
<template>
  <div
    ref="pane"
    class="gantt-timeline h-full overflow-x-auto overflow-y-hidden"
    aria-label="محور زمان"
    dir="rtl"
    @scroll.passive="onHorizontalScroll"
  >
    <div class="h-full" :style="{ width: scale.size + 'px' }">
      <div class="relative h-11 border-b bg-canvas">
        <svg
          :width="hWindow.width"
          :height="rowHeight"
          :viewBox="`${hWindow.minX} 0 ${hWindow.width} ${rowHeight}`"
          class="absolute left-0 top-0 block text-[11px] text-muted"
          :style="{ transform: `translate3d(${hWindow.minX}px, 0, 0)` }"
        >
          <g v-for="(set, index) in [visibleBands, visibleTicks]" :key="index">
            <g v-for="t in set" :key="t.x">
              <rect
                :x="t.x"
                :y="index * 22"
                :width="t.width"
                height="22"
                fill="none"
                stroke="var(--color-border)"
              />
              <text
                v-if="t.width >= t.text.length * 5.2"
                :x="t.x + t.width / 2"
                :y="index * 22 + 15"
                text-anchor="middle"
                fill="currentColor"
                :class="{ 'font-bold text-ink': !index }"
              >
                {{ t.text }}
              </text>
            </g>
          </g>
        </svg>
      </div>
      <div class="relative h-[calc(100%-44px)] overflow-clip">
        <svg
          :width="hWindow.width"
          :height="svgHeight"
          :viewBox="`${hWindow.minX} ${vWindow.offsetY} ${hWindow.width} ${svgHeight}`"
          class="absolute left-0 top-0 block"
          :style="{
            transform: `translate3d(${hWindow.minX}px, ${vWindow.offsetY - scrollTop}px, 0)`,
            willChange: 'transform',
          }"
        >
          <defs v-if="scale.gridStepPx > 0">
            <pattern
              :id="gridPatternId"
              patternUnits="userSpaceOnUse"
              :x="scale.gridOriginX"
              y="0"
              :width="scale.gridStepPx"
              height="6"
            >
              <line x1="0" y1="0" x2="0" y2="3" stroke="var(--color-border)" opacity=".6" />
            </pattern>
          </defs>
          <g v-for="b in visibleBars" :key="b.row.id">
            <rect
              :x="hWindow.minX"
              :y="b.top"
              :width="hWindow.width"
              :height="b.height"
              :fill="
                b.row.id === selected || ('task' in b.row && b.row.changed)
                  ? 'var(--color-surface)'
                  : !('task' in b.row)
                    ? 'var(--color-canvas)'
                    : 'transparent'
              "
            />
            <line
              :x1="hWindow.minX"
              :x2="hWindow.maxX"
              :y1="b.top + b.height"
              :y2="b.top + b.height"
              stroke="var(--color-border)"
            />
          </g>
          <rect
            v-if="scale.gridStepPx > 0"
            :x="hWindow.minX"
            :y="vWindow.offsetY"
            :width="hWindow.width"
            :height="svgHeight"
            :fill="`url(#${gridPatternId})`"
            class="pointer-events-none"
          />
          <template v-else>
            <line
              v-for="t in visibleTicks"
              :key="t.x"
              :x1="t.x"
              :x2="t.x"
              :y1="vWindow.offsetY"
              :y2="vWindow.offsetY + svgHeight"
              stroke="var(--color-border)"
              opacity=".6"
              stroke-dasharray="3 3"
            />
          </template>
          <line
            v-if="showToday"
            :x1="scale.today"
            :x2="scale.today"
            :y1="vWindow.offsetY"
            :y2="vWindow.offsetY + svgHeight"
            stroke="var(--color-accent)"
            stroke-width="2"
            stroke-dasharray="6 4"
          />
          <GanttDependencies :bars="bars" :links="links" :bounds="viewportBounds" />
          <GanttBars
            :bars="visibleBars"
            :h-window="hWindow"
            @select="$emit('select', $event)"
            @hover="hover"
            @hide="hide"
          />
        </svg>
      </div>
    </div>
    <GanttTooltip v-if="tip" v-bind="tip" />
  </div>
</template>
