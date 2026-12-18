<script setup lang="ts" generic="T extends { id: string | number }">
import EmptyState from './EmptyState.vue'
defineProps<{ rows: readonly T[]; columns: { key: keyof T & string; label: string }[] }>()
</script>
<template>
  <div class="overflow-auto">
    <table class="w-full whitespace-nowrap text-start text-sm tabular-nums">
      <thead class="bg-surface text-muted">
        <tr>
          <th v-for="c in columns" :key="c.key" class="p-3 text-start">{{ c.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="border-t hover:bg-canvas">
          <td v-for="c in columns" :key="c.key" class="p-3">
            <slot :name="c.key" :row="row" :value="row[c.key]">{{ row[c.key] }}</slot>
          </td>
        </tr>
      </tbody>
    </table>
    <EmptyState v-if="!rows.length" />
  </div>
</template>
