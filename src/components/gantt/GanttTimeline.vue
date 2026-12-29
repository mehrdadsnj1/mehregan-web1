<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { Project, JalaliDate, TaskDependency } from '../../types/project'
import { rowHeight, timeScale, barLayout, type GanttRow, type Activity } from '../../engines/ganttLayout'
import { fa } from '../../utils/persian'
import GanttDependencies from './GanttDependencies.vue'
import GanttTooltip from './GanttTooltip.vue'

const props = defineProps<{
  rows: GanttRow[]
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
let observer: ResizeObserver
const scale = computed(() =>
  timeScale(props.project, props.duration, props.zoom, width.value, props.today, props.compare),
)
const bars = computed(() => barLayout(props.rows, scale.value))
const height = computed(() => props.rows.length * rowHeight)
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
  tip.value = undefined
}
watch(bars, hide)
watch(
  () => props.rows.find((r) => 'task' in r && r.changed)?.id,
  (id) => {
    if (!id || !pane.value) return
    const b = bars.value.find((b) => b.row.id === id)
    if (b) pane.value.scrollLeft = (b.start + b.finish + width.value) / 2 - scale.value.size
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
  window.removeEventListener('scroll', hide, true)
})
function color(a: Activity) {
  return a.task.progressPercent >= 100 ? 'text-success' : a.timing.isCritical ? 'text-danger' : 'text-primary'
}
</script>
<template>
  <div
    ref="pane"
    class="gantt-timeline h-full overflow-x-auto overflow-y-hidden"
    aria-label="محور زمان"
    dir="rtl"
  >
    <div class="h-full" :style="{ width: scale.size + 'px' }">
      <svg :width="scale.size" :height="rowHeight" class="block border-b bg-canvas text-[11px] text-muted">
        <g v-for="(set, index) in [scale.bands, scale.ticks]" :key="index">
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
      <div class="h-[calc(100%-44px)] overflow-clip">
        <svg :width="scale.size" :height="height" class="block" style="transform: translateY(var(--shift))">
          <g v-for="b in bars" :key="b.row.id">
            <rect
              :y="b.y - 22"
              :width="scale.size"
              :height="rowHeight"
              :fill="
                b.row.id === selected || ('task' in b.row && b.row.changed)
                  ? 'var(--color-surface)'
                  : !('task' in b.row)
                    ? 'var(--color-canvas)'
                    : 'transparent'
              "
            />
            <line :y1="b.y + 22" :y2="b.y + 22" :x2="scale.size" stroke="var(--color-border)" />
          </g>
          <line
            v-for="t in scale.ticks"
            :key="t.x"
            :x1="t.x"
            :x2="t.x"
            :y2="height"
            stroke="var(--color-border)"
            opacity=".6"
            stroke-dasharray="3 3"
          />
          <line
            v-if="scale.today !== undefined"
            :x1="scale.today"
            :x2="scale.today"
            :y2="height"
            stroke="var(--color-accent)"
            stroke-width="2"
            stroke-dasharray="6 4"
          />
          <GanttDependencies :bars="bars" :links="links" />
          <g v-for="b in bars" :key="b.row.id">
            <g
              v-if="'task' in b.row"
              class="cursor-pointer outline-none focus-visible:stroke-accent"
              role="button"
              :data-changed="b.row.changed || undefined"
              tabindex="0"
              :aria-label="b.row.label"
              :aria-description="b.row.task.isMilestone ? 'نقطه عطف، ۰ روز' : 'پیشرفت ' + fa(b.row.task.progressPercent) + '٪'"
              :class="color(b.row)"
              @click="$emit('select', b.row.id)"
              @keydown.enter="$emit('select', b.row.id)"
              @keydown.space.prevent="$emit('select', b.row.id)"
              @mouseenter="hover($event, b.row)"
              @mouseleave="hide"
              @focus="hover($event, b.row)"
              @blur="hide"
            >
              <path
                v-if="b.baseline && !b.baseline.width"
                :transform="`translate(${b.baseline.x} ${b.y + 16})`"
                d="M0 -4 L4 0 0 4 -4 0 Z"
                class="baseline fill-accent"
              />
              <rect
                v-else-if="b.baseline"
                :x="b.baseline.x"
                :y="b.y + 14"
                :width="b.baseline.width"
                height="4"
                rx="2"
                class="baseline fill-accent"
              />
              <path
                v-if="b.row.task.isMilestone"
                :data-milestone="b.row.id"
                :transform="`translate(${b.start} ${b.y})`"
                d="M0 -11 L11 0 0 11 -11 0 Z"
                fill="currentColor"
              />
              <rect
                v-else
                :data-bar="b.row.id"
                :x="b.finish"
                :y="b.y - 10"
                :width="b.width"
                height="20"
                rx="3"
                fill="currentColor"
                :stroke="b.row.changed ? 'var(--color-accent)' : undefined"
                stroke-width="3"
              />
              <rect
                v-if="b.width && b.row.task.progressPercent"
                :x="b.start - (b.width * b.row.task.progressPercent) / 100"
                :y="b.y + 4"
                :width="(b.width * b.row.task.progressPercent) / 100"
                height="4"
                rx="2"
                fill="white"
                opacity=".7"
              />
              <text
                v-if="b.width > b.row.task.name.length * 7 + 18"
                :x="b.start - 7"
                :y="b.y + 4"
                fill="white"
                font-size="11"
              >
                {{ fa(b.row.task.name) }}
              </text>
            </g>
            <path
              v-else-if="b.width"
              :d="
                'M' + b.finish + ' ' + (b.y + 5) + ' v-9 h' + b.width + ' v9 l-5 -5 H' + (b.finish + 5) + ' Z'
              "
              :class="b.row.timing.isCritical ? 'fill-danger' : 'fill-ink'"
            />
          </g>
        </svg>
      </div>
    </div>
    <GanttTooltip v-if="tip" v-bind="tip" />
  </div>
</template>
