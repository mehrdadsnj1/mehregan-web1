<script setup lang="ts">
import { computed } from 'vue'
import { TableProperties } from 'lucide-vue-next'
import type { Wizard } from '../../composables/useProjectWizard'
import { useProjectBoq } from '../../composables/useProjectBoq'
import { spaceLabel } from '../../engines/boq'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import DataTable from '../ui/DataTable.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import BoqExcelModal from './BoqExcelModal.vue'
const { wizard } = defineProps<{ wizard: Wizard }>()
const { draft, editable } = wizard
const { active, unit, search, counts, sums, activities, quantity, enabled, available, change, toggle } =
  useProjectBoq(wizard)
const tabs = computed(() =>
  draft.value.unitTypes.map((t) => ({
    value: t.id,
    label: t.name + ' (' + fa(counts.value.get(t.id) ?? 0) + ')',
  })),
)
const columns = computed(() => [
  { label: 'انتخاب', slot: 'selected' },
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
      <BoqExcelModal :wizard="wizard" />
      <BaseTabs v-model="active" :tabs="tabs" />
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs leading-6 text-muted">
          مقدار را برای یک نمونه از تیپ وارد کنید. جمع کل، همه تیپ‌ها و طبقات را در بر می‌گیرد.
        </p>
        <BaseInput v-model="search" aria-label="جستجوی فعالیت" placeholder="جستجوی کد، فعالیت یا تخصص" />
      </div>
      <DataTable :key="active" class="rounded-lg border" :rows="activities" :columns="columns">
        <template #selected="{ row }">
          <BaseToggle
            :disabled="!editable"
            :model-value="enabled(row)"
            :aria-label="'انتخاب ' + row.name"
            @update:model-value="toggle(row)"
          />
        </template>
        <template #activity="{ row }">
          <p class="font-medium">{{ row.name }}</p>
          <small class="text-muted"
            ><bdi dir="ltr">{{ fa(row.code) }}</bdi> • {{ row.specialty }}</small
          >
        </template>
        <template v-for="space in unit.spaces" :key="space.id" #[`space-${space.id}`]="{ row }">
          <div v-if="available(space, row)" class="mx-auto w-24">
            <BaseNumber
              :model-value="quantity(space, row)"
              :label="row.name + ' ' + spaceLabel(space)"
              :disabled="!editable"
              blank-zero
              @update:model-value="change(space, row, $event)"
            />
          </div>
          <span v-else class="text-muted">—</span>
        </template>
        <template #total="{ row }"
          ><b class="text-primary">{{ fa(sums.get(row.id)?.toNumber() ?? 0) }}</b></template
        >
      </DataTable>
    </div>
  </BaseCard>
</template>
