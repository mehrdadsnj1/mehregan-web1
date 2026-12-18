<script setup lang="ts">
import { computed, ref } from 'vue'
import { Calculator, Gauge, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseButton from '../ui/BaseButton.vue'
import WbsNumber from './WbsNumber.vue'
import { calculateDuration } from '../../engines/scheduler'
import { fa } from '../../utils/persian'
import type { WbsActivity } from '../../types/wbs'
const props = defineProps<{ item: WbsActivity; editable: boolean }>()
const crewOpen = ref(props.item.productivity.baseCrew.some((c) => !c.trade))
const rates = computed(() => props.item.productivity)
const crew = computed(() => rates.value.baseCrew.map((c) => fa(c.count) + ' ' + c.trade).join(' + '))
const preview = computed(() => {
  try {
    return fa(calculateDuration(500, rates.value.averageDailyRate, 1))
  } catch {
    return ''
  }
})
</script>
<template>
  <BaseCard class="rounded-xl">
    <h3 class="mb-4 flex items-center gap-2 font-bold">
      <Gauge class="text-primary" :size="19" />راندمان استاندارد و ترکیب اکیپ
    </h3>
    <div class="grid gap-3 rounded-xl border bg-canvas p-3 sm:grid-cols-3">
      <div class="min-w-0">
        <p class="mb-1 text-xs text-muted">ترکیب اکیپ پایه</p>
        <button
          type="button"
          class="flex w-full items-center justify-center gap-1 rounded-md border bg-card px-1 py-1.5 text-[13px] disabled:opacity-100"
          :aria-expanded="crewOpen"
          @click="crewOpen = !crewOpen"
        >
          {{ crew || 'تعریف اکیپ' }}<Pencil v-if="editable" :size="12" class="text-muted" />
        </button>
      </div>
      <label class="min-w-0 text-xs text-muted"
        >راندمان میانگین روزانه
        <span class="mt-1 flex items-center gap-2"
          ><WbsNumber
            v-model="rates.averageDailyRate"
            label="راندمان میانگین روزانه"
            class="font-bold"
          /><span class="shrink-0">{{ item.unit }}/روز</span></span
        >
      </label>
      <label class="min-w-0 text-xs text-muted"
        >حداقل محافظه‌کارانه
        <span class="mt-1 flex items-center gap-2"
          ><WbsNumber v-model="rates.minimumDailyRate" label="حداقل راندمان روزانه" /><span class="shrink-0"
            >{{ item.unit }}/روز</span
          ></span
        >
      </label>
      <div v-if="crewOpen && editable" class="grid gap-2 border-t pt-3 sm:col-span-3">
        <div
          v-for="(member, i) in rates.baseCrew"
          :key="i"
          class="grid grid-cols-[1fr_5rem_auto] items-center gap-2"
        >
          <BaseInput v-model="member.trade" aria-label="تخصص عضو اکیپ" placeholder="تخصص" />
          <WbsNumber v-model="member.count" integer label="تعداد نفرات" />
          <button aria-label="حذف عضو اکیپ" class="p-2 text-danger" @click="rates.baseCrew.splice(i, 1)">
            <Trash2 :size="16" />
          </button>
        </div>
        <BaseButton
          variant="ghost"
          class="justify-self-start"
          @click="rates.baseCrew.push({ trade: '', count: 1 })"
          ><Plus :size="15" />افزودن تخصص</BaseButton
        >
      </div>
    </div>
    <p class="mt-4 flex items-center gap-2 text-[13px] text-muted" aria-live="polite">
      <Calculator :size="16" class="text-accent" />
      <span v-if="preview"
        >اجرای ۵۰۰ {{ item.unit }} با ۱ اکیپ پایه و راندمان میانگین،
        <strong class="text-primary">{{ preview }} روز کاری</strong> زمان می‌برد.</span
      >
      <span v-else class="text-danger">راندمان میانگین را اصلاح کنید.</span>
    </p>
  </BaseCard>
</template>
