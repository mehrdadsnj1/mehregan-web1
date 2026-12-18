<script setup lang="ts">
defineOptions({ inheritAttrs: false })
defineProps<{ label?: string; options: { label: string; value: string }[] }>()
const value = defineModel<string>()
</script>
<template>
  <label class="grid gap-1 text-xs text-muted"
    >{{ label
    }}<select
      v-model="value"
      class="w-full rounded border bg-card px-3 py-2 text-sm text-ink"
      v-bind="$attrs"
    >
      <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select></label
  >
</template>
