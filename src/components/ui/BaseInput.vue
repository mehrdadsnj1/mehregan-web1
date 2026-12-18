<script setup lang="ts">
defineOptions({ inheritAttrs: false })
defineProps<{ label?: string }>()
const value = defineModel<string | number | undefined>()
</script>
<template>
  <label class="grid gap-1 text-sm"
    >{{ label }}<input v-model="value" class="w-full rounded border bg-card px-3 py-2" v-bind="$attrs"
  /></label>
</template>
