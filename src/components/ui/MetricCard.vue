<script setup lang="ts">
import type { Component } from 'vue'
import { fa } from '../../utils/persian'
import BaseButton from './BaseButton.vue'
const tones = {
  primary: 'text-primary bg-primary/10',
  danger: 'text-danger bg-danger/10',
  gold: 'text-ink bg-accent/20',
  muted: 'text-muted bg-surface',
}
defineProps<{ label: string; value: number; icon: Component; tone: keyof typeof tones; active?: boolean }>()
</script>
<template>
  <BaseButton
    variant="ghost"
    class="min-w-0 justify-start! gap-3! rounded-lg! border bg-card p-3! text-start hover:border-accent xl:p-4!"
    :class="active && 'border-primary ring-1 ring-primary'"
  >
    <span class="hidden rounded-lg p-2 sm:block" :class="tones[tone]"
      ><component :is="icon" :size="21"
    /></span>
    <span class="grid gap-1"
      ><span class="text-xs">{{ label }}</span
      ><strong class="text-2xl leading-7 text-ink">{{ fa(value) }}</strong></span
    >
  </BaseButton>
</template>
