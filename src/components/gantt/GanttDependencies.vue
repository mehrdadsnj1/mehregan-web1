<script setup lang="ts">
import { computed, useId } from 'vue'
import {
  dependencyPaths,
  filterDependencyPaths,
  type GanttBar,
  type ViewportBounds,
} from '../../engines/ganttLayout'
import type { TaskDependency } from '../../types/project'
const props = defineProps<{
  bars: GanttBar[]
  links: readonly TaskDependency[]
  bounds?: ViewportBounds
}>()
const allPaths = computed(() => dependencyPaths(props.bars, props.links))
const paths = computed(() =>
  props.bounds ? filterDependencyPaths(allPaths.value, props.bounds) : allPaths.value,
)
const marker = useId()
</script>
<template>
  <g class="pointer-events-none" aria-hidden="true">
    <defs>
      <marker
        :id="marker"
        markerUnits="userSpaceOnUse"
        markerWidth="7"
        markerHeight="7"
        refX="6"
        refY="3.5"
        orient="auto"
      >
        <path d="M0 0 L6 3.5 L0 7Z" fill="context-stroke" />
      </marker>
    </defs>
    <path
      v-for="{ i, path, link, critical } in paths"
      :key="i"
      :d="path"
      :data-link="link.type"
      :data-from="link.predecessorTaskId"
      :data-to="link.successorTaskId"
      :marker-end="'url(#' + marker + ')'"
      fill="none"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linejoin="round"
      :class="critical ? 'text-danger/80' : 'text-muted/60'"
      :stroke-dasharray="link.source === 'capacity' || link.source === 'crewContinuity' ? '4 2' : undefined"
    />
  </g>
</template>
