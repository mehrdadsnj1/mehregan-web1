<script setup lang="ts">
import { ref, watch } from 'vue'
import { fa, latinDigits } from '../../utils/persian'
import BaseInput from './BaseInput.vue'
const props = defineProps<{
  modelValue: number | undefined
  label: string
  integer?: boolean
  signed?: boolean
  blankZero?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const text = ref('')
function format() {
  const value = props.modelValue
  if (value === undefined || (props.blankZero && value === 0)) text.value = ''
  else if (Number.isFinite(value)) text.value = fa(value)
}
watch(
  () => props.modelValue,
  (value) => {
    if (!text.value || Number(latinDigits(text.value)) !== value) format()
  },
  { immediate: true },
)
function input(value?: number | string) {
  const raw = latinDigits(String(value ?? '').trim())
  text.value = fa(raw)
  const digits = props.signed ? raw.replace(/^[+-]/, '') : raw
  const valid = props.integer ? /^\d+$/.test(digits) : /^(?:\d+\.?\d*|\.\d+)$/.test(digits)
  emit('update:modelValue', !raw && props.blankZero ? 0 : valid ? Number(raw) : NaN)
}
</script>
<template>
  <BaseInput
    :model-value="text"
    :disabled="disabled"
    :aria-label="label"
    :aria-invalid="Number.isNaN(modelValue)"
    :inputmode="signed ? 'text' : integer ? 'numeric' : 'decimal'"
    dir="ltr"
    class="min-w-0 text-center tabular-nums aria-invalid:border-danger"
    :placeholder="blankZero ? '۰' : ''"
    @update:model-value="input"
    @blur="format"
  />
</template>
