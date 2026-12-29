<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
const legacySteps = [
  'مشخصات پروژه، طبقات و تیپ واحدها',
  'متره و برآورد هوشمند',
  'الگوی اجرا و تداوم اکیپ‌ها',
  'پیش‌نمایش و ثبت پروژه',
]
defineProps<{ step: number; busy: boolean; steps?: string[] }>()
defineEmits<{ go: [step: number] }>()
</script>
<template>
  <nav aria-label="مراحل تعریف پروژه" class="grid gap-1 rounded-lg border bg-card p-2 md:gap-2" :class="steps ? 'grid-cols-5' : 'grid-cols-4'">
    <BaseButton
      v-for="(label, i) in steps ?? legacySteps"
      :data-testid="steps ? 'catalog-step-'+(i+1) : undefined"
      :key="label"
      :aria-label="label"
      :aria-current="step === i + 1 ? 'step' : undefined"
      :disabled="busy"
      variant="ghost"
      class="!justify-center !px-1 text-start !text-xs leading-5 lg:!justify-start xl:!px-3"
      :class="step === i + 1 ? 'bg-primary/10 font-bold !text-primary' : ''"
      @click="$emit('go', i + 1)"
    >
      <span
        class="grid size-7 shrink-0 place-items-center rounded-full border"
        :class="step >= i + 1 ? 'border-primary bg-primary text-card' : 'bg-canvas text-muted'"
      >
        <Check v-if="step > i + 1" :size="14" /><template v-else>{{ fa(i + 1) }}</template>
      </span>
      <span class="hidden md:inline">{{ label }}</span>
    </BaseButton>
    <span class="col-span-full py-1 text-center text-xs font-bold text-primary md:hidden">{{
      (steps ?? legacySteps)[step - 1]
    }}</span>
  </nav>
</template>
