<script setup lang="ts">
import type { Activity } from '../../engines/ganttLayout'
import { fa, faQuantity } from '../../utils/persian'
defineProps<{ item: Activity; x: number; y: number }>()
</script>
<template>
  <Teleport to="body">
    <div
      role="tooltip"
      dir="rtl"
      class="pointer-events-none fixed z-40 w-64 rounded-lg bg-ink p-3 text-xs leading-6 text-white shadow-lg"
      :style="{ insetInlineStart: x + 'px', insetBlockStart: y + 'px' }"
    >
      <strong>{{ item.label }}</strong>
      <p v-if="item.task.isMilestone">نقطه عطف · ۰ روز</p>
      <p v-else-if="item.task.catalogWbsCode">
        {{ faQuantity(item.task.volume.exactValue ?? item.task.volume.value, item.task.volume.unit) }}
        · {{ fa(item.timing.durationDays) }} روز
      </p>
      <p>
        {{ fa(item.timing.startDate) }} تا {{ fa(item.timing.finishDate) }} ·
        {{ fa(item.task.progressPercent) }}٪
      </p>
      <p dir="ltr" class="flex justify-between">
        <span>ES {{ fa(item.timing.es) }}</span
        ><span>EF {{ fa(item.timing.ef) }}</span> <span>LS {{ fa(item.timing.ls) }}</span
        ><span>LF {{ fa(item.timing.lf) }}</span>
      </p>
      <p>شناوری کل {{ fa(item.timing.totalFloat) }} روز</p>
    </div>
  </Teleport>
</template>
