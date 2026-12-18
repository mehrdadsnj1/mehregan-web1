<script setup lang="ts">
const on = defineModel<boolean>()
</script>
<template>
  <button
    type="button"
    role="switch"
    :aria-checked="!!on"
    class="inline-flex items-center gap-2"
    @click="on = !on"
  >
    <span class="flex w-10 rounded-full p-1" :class="on ? 'justify-end bg-primary' : 'bg-muted/50'"
      ><span class="size-4 rounded-full bg-white" /></span
    ><slot />
  </button>
</template>
