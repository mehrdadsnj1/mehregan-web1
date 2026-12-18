<script setup lang="ts">
defineProps<{ title?: string }>()
</script>
<template>
  <div class="grid justify-items-center gap-3 py-12 text-center text-sm text-muted">
    <slot name="icon" />
    <h2 class="text-base font-bold text-ink">{{ title ?? 'موردی یافت نشد' }}</h2>
    <slot />
  </div>
</template>
