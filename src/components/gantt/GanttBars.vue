<script setup lang="ts">
import type { Activity, GanttBar, HorizontalWindow } from '../../engines/ganttLayout'
import { fa } from '../../utils/persian'

const props = defineProps<{
  bars: GanttBar[]
  hWindow: HorizontalWindow
}>()
defineEmits<{
  select: [id: string]
  hover: [event: MouseEvent | FocusEvent, item: Activity]
  hide: []
}>()

function inHorizontalView(b: GanttBar) {
  const { minX, maxX } = props.hWindow
  const left = Math.min(b.finish, b.start - 12, b.baseline ? b.baseline.x - 6 : Infinity)
  const right = Math.max(
    b.start + 12,
    b.baseline ? b.baseline.x + b.baseline.width + 6 : -Infinity,
  )
  return right >= minX && left <= maxX
}

function color(a: Activity) {
  return a.task.progressPercent >= 100
    ? 'text-success'
    : a.timing.isCritical
      ? 'text-danger'
      : 'text-primary'
}
</script>
<template>
  <template v-for="b in bars" :key="b.row.id">
    <g v-if="inHorizontalView(b)">
      <g
        v-if="'task' in b.row"
        class="cursor-pointer outline-none focus-visible:stroke-accent"
        role="button"
        :data-changed="b.row.changed || undefined"
        tabindex="0"
        :aria-label="b.row.label"
        :aria-description="
          b.row.task.isMilestone ? 'نقطه عطف، ۰ روز' : 'پیشرفت ' + fa(b.row.task.progressPercent) + '٪'
        "
        :class="color(b.row)"
        @click="$emit('select', b.row.id)"
        @keydown.enter="$emit('select', b.row.id)"
        @keydown.space.prevent="$emit('select', b.row.id)"
        @mouseenter="$emit('hover', $event, b.row)"
        @mouseleave="$emit('hide')"
        @focus="$emit('hover', $event, b.row)"
        @blur="$emit('hide')"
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
        :d="'M' + b.finish + ' ' + (b.y + 5) + ' v-9 h' + b.width + ' v9 l-5 -5 H' + (b.finish + 5) + ' Z'"
        :class="b.row.timing.isCritical ? 'fill-danger' : 'fill-ink'"
      />
    </g>
  </template>
</template>
