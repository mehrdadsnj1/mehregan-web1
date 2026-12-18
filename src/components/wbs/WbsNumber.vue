<script setup lang="ts">
import { ref, watch } from 'vue'
import { fa, latinDigits } from '../../utils/persian'
const value = defineModel<number>({ required: true })
defineProps<{ label: string; integer?: boolean }>()
const text = ref('')
function format() {
  if (Number.isFinite(value.value)) text.value = fa(value.value)
}
watch(
  value,
  () => {
    if (Number(latinDigits(text.value)) !== value.value || !text.value) format()
  },
  { immediate: true },
)
function change(e: Event) {
  const raw = latinDigits((e.target as HTMLInputElement).value.trim())
  text.value = fa(raw)
  value.value = /^-?(?:\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN
}
</script>
<template>
  <input
    :value="text"
    :aria-label="label"
    :inputmode="integer ? 'numeric' : 'decimal'"
    dir="ltr"
    class="min-w-0 w-full rounded-md border bg-card px-1 py-1.5 text-center text-sm text-ink tabular-nums"
    @input="change"
    @blur="format"
  />
</template>
