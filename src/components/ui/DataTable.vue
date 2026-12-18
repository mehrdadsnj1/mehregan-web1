<script setup lang="ts" generic="T extends { id: string | number }">
import EmptyState from './EmptyState.vue'
type Column = { label: string; center?: boolean } & ({ key: keyof T & string } | { slot: string })
defineProps<{ rows: readonly T[]; columns: readonly Column[] }>()
function name(column: Column) {
  return 'key' in column ? column.key : column.slot
}
function value(row: T, column: Column) {
  return 'key' in column ? row[column.key] : undefined
}
</script>
<template>
  <div class="overflow-auto">
    <table class="w-full whitespace-nowrap text-start text-sm tabular-nums">
      <thead class="bg-surface text-muted">
        <tr>
          <th
            v-for="c in columns"
            :key="name(c)"
            class="p-3"
            :class="c.center ? 'text-center' : 'text-start'"
          >
            {{ c.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="border-t hover:bg-canvas">
          <td v-for="c in columns" :key="name(c)" class="px-3 py-2.5" :class="{ 'text-center': c.center }">
            <slot :name="name(c)" :row="row" :value="value(row, c)">{{ value(row, c) }}</slot>
          </td>
        </tr>
      </tbody>
    </table>
    <EmptyState v-if="!rows.length" />
  </div>
</template>
