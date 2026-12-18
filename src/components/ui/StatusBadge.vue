<script setup lang="ts">
const styles = {
  primary: 'bg-primary text-white',
  gold: 'bg-accent/20 text-[#755721]',
  success: 'bg-success/10 text-success',
  danger: 'bg-danger/10 text-danger',
  warning: 'bg-warning/15 text-[#884900]',
  neutral: 'bg-surface text-muted',
}
defineProps<{ variant?: keyof typeof styles }>()
</script>
<template>
  <span
    class="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium"
    :class="styles[variant ?? 'neutral']"
    ><slot
  /></span>
</template>
