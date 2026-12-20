<script setup lang="ts">
defineOptions({ inheritAttrs: false })
defineProps<{ tabs: { value: string; label: string }[] }>()
const active = defineModel<string>()
</script>
<template>
  <div v-bind="$attrs" class="flex gap-4 overflow-auto border-b">
    <button
      v-for="t in tabs"
      :key="t.value"
      type="button"
      :aria-pressed="active === t.value"
      class="shrink-0 border-b-2 p-2"
      :class="active === t.value ? 'border-primary text-primary' : 'border-transparent text-muted'"
      @click="active = t.value"
    >
      {{ t.label }}
    </button>
  </div>
  <slot :active="active" />
</template>
