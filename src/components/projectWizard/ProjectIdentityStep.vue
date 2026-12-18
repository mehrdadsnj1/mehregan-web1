<script setup lang="ts">
import { computed } from 'vue'
import { Building2 } from 'lucide-vue-next'
import type { Wizard } from '../../composables/useProjectWizard'
import type { JalaliDate } from '../../types/project'
import { fa, latinDigits } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import UnitTypesEditor from './UnitTypesEditor.vue'
import FloorMatrix from './FloorMatrix.vue'
const props = defineProps<{ wizard: Wizard }>()
const { draft, editable } = props.wizard
const date = computed({
  get: () => fa(draft.value.startDate),
  set: (value: string) => {
    draft.value.startDate = latinDigits(value) as JalaliDate
  },
})
</script>
<template>
  <BaseCard>
    <template #header
      ><span class="flex items-center gap-2"
        ><Building2 :size="18" class="text-primary" />مشخصات پروژه</span
      ></template
    >
    <fieldset :disabled="!editable" class="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-12">
      <div class="xl:col-span-6">
        <BaseInput v-model="draft.name" label="نام پروژه" placeholder="نام پروژه را وارد کنید" />
      </div>
      <div class="xl:col-span-3">
        <BaseInput v-model="draft.code" label="کد پروژه" dir="auto" placeholder="PRJ-01" />
      </div>
      <div class="xl:col-span-3">
        <BaseInput v-model="date" label="تاریخ شروع (شمسی)" dir="ltr" placeholder="۱۴۰۵/۰۱/۲۶" />
      </div>
      <div class="xl:col-span-6">
        <BaseInput v-model="draft.location" label="موقعیت پروژه" placeholder="استان، شهر و نشانی" />
      </div>
      <div class="sm:col-span-2 xl:col-span-6">
        <BaseInput v-model="draft.description" label="توضیحات" placeholder="شرح کوتاه پروژه" />
      </div>
    </fieldset>
  </BaseCard>
  <div class="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-12">
    <UnitTypesEditor :wizard="wizard" class="min-w-0 xl:col-span-7" />
    <FloorMatrix :wizard="wizard" class="min-w-0 xl:col-span-5" />
  </div>
</template>
