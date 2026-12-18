<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import BaseButton from '../ui/BaseButton.vue'
defineProps<{ label: string }>()
defineEmits<{ move: [step: number] }>()
</script>
<template>
  <div class="inline-flex items-center gap-1">
    <BaseButton class="p-1!" variant="ghost" :aria-label="label + ' قبلی'" @click="$emit('move', -1)"
      ><ChevronRight :size="15"
    /></BaseButton>
    <span>{{ label }}</span>
    <BaseButton class="p-1!" variant="ghost" :aria-label="label + ' بعدی'" @click="$emit('move', 1)"
      ><ChevronLeft :size="15"
    /></BaseButton>
  </div>
</template>
