<script setup lang="ts">
const styles = {
  primary: 'bg-primary text-white',
  accent: 'bg-accent text-ink',
  outline: 'border border-primary text-primary',
  ghost: 'text-muted hover:bg-surface',
  danger: 'bg-danger text-white',
}
defineProps<{ variant?: keyof typeof styles }>()
</script>
<template>
  <button
    type="button"
    class="inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium hover:brightness-95"
    :class="styles[variant ?? 'primary']"
  >
    <slot />
  </button>
</template>
