<script setup lang="ts">
import { UsersRound, Workflow } from 'lucide-vue-next'
import type { Wizard } from '../../composables/useProjectWizard'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseToggle from '../ui/BaseToggle.vue'
const props = defineProps<{ wizard: Wizard }>()
const { draft, editable } = props.wizard
const patterns = [
  { field: 'floorMode', title: 'اجرای طبقات', serial: 'طبقه به طبقه', parallel: 'همزمان' },
  { field: 'unitMode', title: 'اجرای واحدهای هر طبقه', serial: 'پشت سر هم', parallel: 'همزمان' },
] as const
const modes = ['serial', 'parallel'] as const
</script>
<template>
  <div class="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2">
    <BaseCard>
      <template #header
        ><span class="flex items-center gap-2"
          ><Workflow :size="18" class="text-primary" />الگوی اجرا و تداوم اکیپ‌ها</span
        ></template
      >
      <fieldset :disabled="!editable" class="grid min-w-0 gap-4">
        <div v-for="(group, i) in draft.floorGroups" :key="group.id" class="grid gap-4 rounded-lg border p-4">
          <h3 class="font-bold text-primary">
            گروه {{ fa(i + 1) }} • {{ group.floors.map((f) => f.label).join('، ') }}
          </h3>
          <div v-for="pattern in patterns" :key="pattern.field">
            <p class="mb-2 text-sm font-medium">{{ pattern.title }}</p>
            <div
              class="grid grid-cols-2 gap-1 rounded-lg border bg-canvas p-1"
              role="group"
              :aria-label="pattern.title"
            >
              <BaseButton
                v-for="mode in modes"
                :key="mode"
                :variant="group[pattern.field] === mode ? 'primary' : 'ghost'"
                :aria-pressed="group[pattern.field] === mode"
                @click="group[pattern.field] = mode"
              >
                {{ mode === 'serial' ? 'سری' : 'موازی' }}
                <span class="hidden text-xs sm:inline">({{ pattern[mode] }})</span>
              </BaseButton>
            </div>
            <div
              v-if="pattern.field === 'floorMode' && group.floorMode === 'serial'"
              class="mt-3 flex items-center justify-between gap-2 text-sm"
            >
              هم‌پوشانی با طبقه قبل (روز)
              <div class="w-24">
                <BaseNumber
                  v-model="group.overlapDays"
                  integer
                  blank-zero
                  :label="'روز هم‌پوشانی گروه ' + fa(i + 1)"
                />
              </div>
            </div>
          </div>
          <p v-if="group.unitMode === 'serial'" class="text-xs leading-6 text-muted">
            ترتیب اجرا در {{ group.floors[0]?.label }} •
            {{ group.floors[0]?.units.map((u) => u.label).join(' ← ') }}
          </p>
        </div>
        <div class="rounded-lg border border-primary/25 bg-primary/5 p-4">
          <BaseToggle v-model="draft.execution.crewContinuity" class="text-start font-bold text-primary"
            >تداوم حرکت اکیپ‌ها بدون خروج از کارگاه</BaseToggle
          >
          <p class="mt-2 text-xs leading-6 text-muted">
            اکیپ یک تخصص پس از پایان کار در یک واحد، در اولین زمان مجاز به واحد یا طبقه بعدی می‌رود.
          </p>
        </div>
      </fieldset>
    </BaseCard>
    <BaseCard>
      <template #header
        ><span class="flex items-center gap-2"
          ><UsersRound :size="18" class="text-primary" />ظرفیت کارگاه و اکیپ‌های تخصصی</span
        ></template
      >
      <fieldset :disabled="!editable" class="grid min-w-0 gap-4">
        <div class="flex items-center justify-between gap-4">
          <div>
            <h3 class="font-bold">حداکثر اکیپ همزمان کارگاه</h3>
            <p class="mt-1 text-xs leading-6 text-muted">مجموع اکیپ‌های در حال کار در همه طبقات</p>
          </div>
          <div class="w-24 shrink-0">
            <BaseNumber v-model="draft.execution.maxCrews" integer label="حداکثر اکیپ همزمان کارگاه" />
          </div>
        </div>
        <div class="rounded-lg border">
          <div class="grid grid-cols-3 gap-3 bg-surface p-3 text-center text-xs text-muted">
            <span class="text-start">تخصص</span><span>تعداد اکیپ</span><span>سقف هر فعالیت</span>
          </div>
          <div
            v-for="crew in draft.execution.specialties"
            :key="crew.specialty"
            class="grid grid-cols-3 items-center gap-3 border-t p-3"
          >
            <span class="text-sm">{{ crew.specialty }}</span>
            <BaseNumber v-model="crew.crews" integer :label="'تعداد اکیپ ' + crew.specialty" />
            <BaseNumber v-model="crew.maxCrews" integer :label="'سقف اکیپ ' + crew.specialty" />
          </div>
        </div>
        <p class="text-xs leading-6 text-muted">
          تعداد اکیپ هر فعالیت در راندمان روزانه آن ضرب می‌شود. در صورت تکمیل ظرفیت کارگاه، شروع فعالیت بعدی
          به تعویق می‌افتد.
        </p>
      </fieldset>
    </BaseCard>
  </div>
</template>
