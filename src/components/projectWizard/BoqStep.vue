<script setup lang="ts">
import { computed, ref } from 'vue'
import { TableProperties } from 'lucide-vue-next'
import type { Wizard } from '../../composables/useProjectWizard'
import { useProjectBoq } from '../../composables/useProjectBoq'
import { spaceLabel } from '../../engines/boq'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import DataTable from '../ui/DataTable.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import BoqExcelModal from './BoqExcelModal.vue'
const { wizard } = defineProps<{ wizard: Wizard }>()
const { draft, editable, staleTemplate, failure } = wizard
const {
  active,
  unit,
  search,
  counts,
  sums,
  activities,
  quantity,
  suggested,
  available,
  change,
  finishChange,
  toggle,
  sources,
  copy,
} = useProjectBoq(wizard)
const copying = ref(false)
const source = ref('')
const target = ref('')
const targets = computed(() => unit.value.spaces.map((s) => ({ label: spaceLabel(s), value: s.id })))
const choices = computed(() =>
  sources.value.filter((s) => s.value !== JSON.stringify([active.value, target.value])),
)
function openCopy() {
  target.value = unit.value.spaces[0]!.id
  source.value = choices.value[0]?.value ?? ''
  copying.value = true
}
function copyActivities() {
  if (copy(source.value, target.value) || failure.value) copying.value = false
}
const tabs = computed(() =>
  draft.value.unitTypes.map((t) => ({
    value: t.id,
    label: t.name + ' (' + fa(counts.value.get(t.id) ?? 0) + ')',
  })),
)
const columns = computed(() => [
  { label: 'فعالیت مادر', slot: 'activity' },
  { label: 'واحد', key: 'unit' as const },
  ...unit.value.spaces.map((s) => ({ label: spaceLabel(s), slot: 'space-' + s.id, center: true })),
  { label: 'جمع کل پروژه', slot: 'total', center: true },
])
</script>
<template>
  <BaseCard class="min-w-0">
    <template #header
      ><span class="flex items-center gap-2"
        ><TableProperties :size="18" class="text-primary" />متره و برآورد هوشمند</span
      ></template
    >
    <template #actions
      ><StatusBadge variant="gold">{{ fa(draft.boq.length) }} مقدار</StatusBadge></template
    >
    <div class="grid min-w-0 grid-cols-1 gap-4">
      <p
        v-if="staleTemplate"
        role="alert"
        class="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm leading-6"
      >
        فضاها یا فعالیت‌های انتخابی تغییر کرده‌اند. الگوی قبلی معتبر نیست. فایل جدید را دانلود کنید.
      </p>
      <BoqExcelModal :wizard="wizard" />
      <BaseTabs v-model="active" :tabs="tabs" />
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs leading-6 text-muted">
          برای هر فضا فعالیت‌ها را انتخاب کنید. مقدار پایه برای یک واحد است. نقطه طلایی یعنی پیشنهاد بانک
          فعالیت‌ها.
        </p>
        <BaseButton v-if="editable && sources.length > 1" variant="outline" @click="openCopy"
          >کپی فعالیت‌ها از فضای مشابه</BaseButton
        >
        <BaseModal v-model="copying" title="کپی فعالیت‌ها از فضای مشابه">
          <div class="grid min-w-0 gap-4">
            <BaseSelect
              v-model="target"
              label="فضای مقصد"
              :options="targets"
              @update:model-value="source = ''"
            />
            <BaseSelect
              v-model="source"
              label="فضای مبدأ"
              :options="[{ label: 'انتخاب فضا', value: '' }, ...choices]"
            />
            <p class="text-sm leading-6">
              انتخاب‌های مقصد جایگزین می‌شوند. مقادیر پایه از مبدأ کپی نمی‌شوند.
            </p>
            <BaseButton :disabled="!source || !editable" @click="copyActivities">اعمال انتخاب‌ها</BaseButton>
          </div>
        </BaseModal>
        <BaseInput v-model="search" aria-label="جستجوی فعالیت" placeholder="جستجوی کد، فعالیت یا تخصص" />
      </div>
      <DataTable
        :key="active"
        class="boq-matrix rounded-lg border sm:max-h-[65dvh]"
        :rows="activities"
        :columns="columns"
      >
        <template #activity="{ row }">
          <p class="font-medium">{{ row.name }}</p>
          <small class="text-muted"
            ><bdi dir="ltr">{{ fa(row.code) }}</bdi> • {{ row.specialty }}</small
          >
        </template>
        <template v-for="space in unit.spaces" :key="space.id" #[`space-${space.id}`]="{ row }">
          <div class="flex items-center justify-between gap-2 sm:justify-center">
            <span class="min-w-0 break-words text-start text-xs sm:hidden">{{ spaceLabel(space) }}</span>
            <div class="flex w-32 shrink-0 items-center gap-2">
              <label class="relative grid size-8 shrink-0 cursor-pointer place-items-center">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :disabled="!editable"
                  :aria-label="'انتخاب ' + row.name + ' در ' + spaceLabel(space)"
                  :checked="available(space, row)"
                  @change="toggle(space, row, $event)"
                />
                <span
                  v-if="suggested(space, row)"
                  class="absolute end-0 top-0 size-1.5 rounded-full bg-accent"
                />
              </label>
              <BaseNumber
                v-if="available(space, row)"
                :model-value="quantity(space, row)"
                :label="row.name + ' ' + spaceLabel(space)"
                :disabled="!editable"
                blank-zero
                @blur="finishChange"
                @update:model-value="change(space, row, $event)"
              />
              <span v-else class="mx-auto text-muted">—</span>
            </div>
          </div>
        </template>
        <template #total="{ row }"
          ><span class="me-2 text-xs text-muted sm:hidden">جمع کل پروژه</span
          ><b class="text-primary">{{ fa(sums.get(row.id)?.toNumber() ?? 0) }}</b></template
        >
      </DataTable>
    </div>
  </BaseCard>
</template>

<style scoped>
@media (width >= 40rem) {
  .boq-matrix :deep(thead th) {
    position: sticky;
    top: 0;
    z-index: 10;
    background: var(--color-surface);
    box-shadow: inset 0 -1px 0 var(--color-border);
  }
}

@media (width < 40rem) {
  .boq-matrix :deep(thead) {
    display: none;
  }
  .boq-matrix :deep(tr) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    white-space: normal;
    border-top-width: 4px;
  }
  .boq-matrix :deep(td:nth-child(n + 3)) {
    grid-column: 1 / -1;
    border-top-width: 1px;
    padding-block: 0.4rem;
  }
  .boq-matrix :deep(td:last-child) {
    background: var(--color-canvas);
  }
}
</style>
