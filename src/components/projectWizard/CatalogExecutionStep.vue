<script setup lang="ts">
import { computed, watch } from 'vue'
import { UsersRound, Workflow } from 'lucide-vue-next'
import type { CatalogWizard } from '../../composables/useCatalogWizard'
import { floorNodes, floorUnitsOf, syncFloorGroups, syncSpecialties } from '../../engines/catalogLbs'
import { fa, latinDigits } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseToggle from '../ui/BaseToggle.vue'

const props = defineProps<{ wizard: CatalogWizard }>()
const d = computed(() => props.wizard.workspace.value!)
const editable = props.wizard.editable

watch(
  d,
  (workspace) => {
    syncFloorGroups(workspace)
    syncSpecialties(workspace)
  },
  { immediate: true },
)

const floorGroups = computed(() => d.value.execution.floorGroups ?? [])
const specialties = computed(() => d.value.execution.specialties ?? [])
const floorsById = computed(() => new Map(floorNodes(d.value).map((f) => [f.id, f])))

const patterns = [
  { field: 'floorMode', title: 'اجرای طبقات', serial: 'طبقه به طبقه', parallel: 'هم‌زمان' },
  { field: 'unitMode', title: 'اجرای واحدهای هر طبقه', serial: 'پشت سر هم', parallel: 'هم‌زمان' },
] as const
const modes = ['serial', 'parallel'] as const

function floorLabels(floorIds: string[]) {
  return floorIds.map((id) => floorsById.value.get(id)?.name ?? id).join('، ')
}

function firstFloorUnits(floorIds: string[]) {
  const first = floorIds[0]
  return first ? floorUnitsOf(d.value, first).map((u) => u.name) : []
}

const maxCrewsText = computed({
  get: () => (d.value.execution.maxCrews === null ? '' : String(d.value.execution.maxCrews)),
  set: (value: string) => {
    const cleaned = latinDigits(value.trim())
    if (!cleaned) {
      d.value.execution.maxCrews = null
      return
    }
    const parsed = Number(cleaned)
    if (Number.isInteger(parsed) && parsed > 0) d.value.execution.maxCrews = parsed
  },
})

function updateSpecialtyCrews(specialty: string, crews: number) {
  const entry = d.value.execution.specialties?.find((s) => s.specialty === specialty)
  if (!entry) return
  entry.crews = Math.max(1, Math.floor(crews || 1))
  if (entry.crews > entry.maxCrews) entry.maxCrews = entry.crews
  // Keep BOQ line crews aligned with the specialty crew setting for Excel & preview parity.
  const matchingCodes = new Set(
    d.value.selections
      .filter((s) => s.specialty === specialty && s.durationMode !== 'milestone')
      .map((s) => s.wbsCode),
  )
  for (const line of d.value.boq) {
    if (matchingCodes.has(line.wbsCode)) line.crews = entry.crews
  }
  for (const t of d.value.archetypes) {
    for (const group of [t, ...t.spaces]) {
      for (const row of group.boq) {
        if (matchingCodes.has(row.wbsCode)) row.crews = entry.crews
      }
    }
  }
}

function updateSpecialtyMax(specialty: string, maxCrews: number) {
  const entry = d.value.execution.specialties?.find((s) => s.specialty === specialty)
  if (!entry) return
  entry.maxCrews = Math.max(1, Math.floor(maxCrews || 1))
  if (entry.crews > entry.maxCrews) updateSpecialtyCrews(specialty, entry.maxCrews)
}
</script>

<template>
  <div class="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2">
    <BaseCard class="min-w-0">
      <template #header>
        <span class="flex items-center gap-2">
          <Workflow :size="18" class="text-primary" />الگوی اجرا و تداوم اکیپ‌ها
        </span>
      </template>

      <fieldset :disabled="!editable" class="grid min-w-0 gap-4">
        <div
          v-for="(group, i) in floorGroups"
          :key="group.id"
          class="grid gap-4 rounded-lg border p-4"
        >
          <h3 class="font-bold text-primary">
            گروه {{ fa(i + 1) }} • {{ floorLabels(group.floorIds) }}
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
                :data-testid="`${pattern.field}-${i}-${mode}`"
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
                  :model-value="group.overlapDays ?? 0"
                  integer
                  blank-zero
                  :label="'روز هم‌پوشانی گروه ' + fa(i + 1)"
                  @update:model-value="group.overlapDays = Math.max(0, Math.floor($event || 0))"
                />
              </div>
            </div>
          </div>

          <p v-if="group.unitMode === 'serial' && firstFloorUnits(group.floorIds).length" class="text-xs leading-6 text-muted">
            ترتیب اجرا در {{ floorsById.get(group.floorIds[0]!)?.name }} •
            {{ firstFloorUnits(group.floorIds).join(' ← ') }}
          </p>
        </div>

        <p v-if="!floorGroups.length" class="rounded-lg bg-canvas p-3 text-xs text-muted">
          طبقه‌ای تعریف نشده است؛ تنظیمات تداوم اکیپ و سقف کارگاه روی کل فعالیت‌های پروژه اعمال می‌شود.
        </p>

        <div class="rounded-lg border border-primary/25 bg-primary/5 p-4">
          <BaseToggle v-model="d.execution.crewContinuity" class="text-start font-bold text-primary">
            تداوم حرکت اکیپ‌ها بدون خروج از کارگاه
          </BaseToggle>
          <p class="mt-2 text-xs leading-6 text-muted">
            اکیپ یک تخصص پس از پایان کار در یک واحد، در اولین زمان مجاز به واحد یا طبقه بعدی می‌رود.
          </p>
        </div>
      </fieldset>
    </BaseCard>

    <BaseCard class="min-w-0">
      <template #header>
        <span class="flex items-center gap-2">
          <UsersRound :size="18" class="text-primary" />ظرفیت کارگاه و اکیپ‌های تخصصی
        </span>
      </template>

      <fieldset :disabled="!editable" class="grid min-w-0 gap-4">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 class="font-bold">حداکثر اکیپ هم‌زمان کارگاه</h3>
            <p class="mt-1 text-xs leading-6 text-muted">مجموع اکیپ‌های در حال کار در همه طبقات (خالی = نامحدود)</p>
          </div>
          <input
            v-model="maxCrewsText"
            type="text"
            dir="ltr"
            inputmode="numeric"
            aria-label="حداکثر اکیپ هم‌زمان کارگاه"
            placeholder="نامحدود"
            class="w-28 shrink-0 rounded-md border bg-card px-3 py-2 text-center text-sm text-ink disabled:bg-canvas"
          />
        </div>

        <div v-if="specialties.length" class="rounded-lg border">
          <div class="grid grid-cols-3 gap-3 bg-surface p-3 text-center text-xs text-muted">
            <span class="text-start">تخصص</span>
            <span>تعداد اکیپ</span>
            <span>سقف هر فعالیت</span>
          </div>
          <div
            v-for="crew in specialties"
            :key="crew.specialty"
            class="grid grid-cols-3 items-center gap-3 border-t p-3"
          >
            <span class="wrap-anywhere text-sm">{{ crew.specialty }}</span>
            <BaseNumber
              :model-value="crew.crews"
              integer
              :label="'تعداد اکیپ ' + crew.specialty"
              @update:model-value="updateSpecialtyCrews(crew.specialty, $event)"
            />
            <BaseNumber
              :model-value="crew.maxCrews"
              integer
              :label="'سقف اکیپ ' + crew.specialty"
              @update:model-value="updateSpecialtyMax(crew.specialty, $event)"
            />
          </div>
        </div>
        <p v-else class="rounded-lg bg-canvas p-3 text-xs text-muted">
          برای فعالیت‌های انتخاب‌شده تخصصی با نیاز به اکیپ ثبت نشده است.
        </p>

        <p class="text-xs leading-6 text-muted">
          تعداد اکیپ هر فعالیت در راندمان روزانه آن ضرب می‌شود. در صورت تکمیل ظرفیت کارگاه، شروع فعالیت بعدی به تعویق می‌افتد.
        </p>
      </fieldset>
    </BaseCard>
  </div>
</template>
