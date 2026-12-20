<script setup lang="ts">
import { Scale, ChevronLeft } from 'lucide-vue-next'
import type { VarianceRow } from '../../services/approvals'
import { wasteLimit } from '../../services/warehouse'
import { varianceStates, varianceStatus } from '../../composables/useApprovalsVariance'
import { decisionLabels } from '../../types/warehouse'
import { faNumber } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import DataTable from '../ui/DataTable.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import EmptyState from '../ui/EmptyState.vue'

defineProps<{ rows: VarianceRow[]; mayResolve: boolean }>()
defineEmits<{ inspect: [row: VarianceRow] }>()
const columns = [
  { slot: 'material', label: 'مصالح و محل اجرا' },
  { slot: 'state', label: 'وضعیت فعالیت' },
  { slot: 'issued', label: 'خروج انبار' },
  { slot: 'reported', label: 'مصرف تجمعی' },
  { slot: 'difference', label: 'اختلاف و درصد' },
  { slot: 'decision', label: 'تصمیم مدیر پروژه' },
]
const status = (row: VarianceRow) => varianceStates[varianceStatus(row)]
function difference(row: VarianceRow) {
  const value = faNumber(row.variance) + ' ' + row.unit
  return row.variancePercent === null ? value : value + ' · ' + faNumber(row.variancePercent) + '٪'
}
const description = (row: VarianceRow) =>
  row.resolution
    ? decisionLabels[row.resolution.decision]
    : row.status === 'in_progress'
      ? 'موجودی باقی‌مانده پای کار — مجاز'
      : status(row).label
</script>
<template>
  <BaseCard class="min-w-0 [&>div]:p-3! lg:[&>div]:p-0!">
    <template #header>
      <span class="grid gap-1">
        <span class="flex items-center gap-2"
          ><Scale :size="19" class="text-primary" />تطابق خروج انبار و مصرف کارگاه</span
        >
        <span class="text-xs font-normal leading-6 text-muted"
          >مبنای محاسبه، مانده تجمعی از اولین سند است. حد پرت مجاز پس از تکمیل {{ faNumber(wasteLimit) }}٪
          است.</span
        >
      </span>
    </template>
    <EmptyState v-if="!rows.length" title="موردی برای این فیلترها یافت نشد." />
    <template v-else>
      <DataTable
        :columns="columns"
        :rows="rows"
        class="hidden rounded-b-lg lg:block [&_td]:whitespace-normal"
      >
        <template #material="{ row }">
          <strong>{{ row.material }}</strong>
          <p class="mt-1 text-xs text-muted">{{ row.activity }} · {{ row.place }}</p>
        </template>
        <template #state="{ row }">
          <StatusBadge :variant="row.status === 'completed' ? 'success' : 'neutral'">{{
            row.status === 'completed' ? 'تکمیل شده' : 'در حال اجرا'
          }}</StatusBadge>
        </template>
        <template #issued="{ row }">{{ faNumber(row.issued) }} {{ row.unit }}</template>
        <template #reported="{ row }">{{ faNumber(row.reported) }} {{ row.unit }}</template>
        <template #difference="{ row }">
          <b class="block" :class="row.requiresPmDecision && 'text-danger'">{{ difference(row) }}</b>
          <p v-if="row.status === 'in_progress'" class="mt-1 text-xs text-muted">{{ description(row) }}</p>
          <StatusBadge v-else class="mt-1" :variant="status(row).tone">{{ status(row).label }}</StatusBadge>
        </template>
        <template #decision="{ row }">
          <span v-if="row.resolution" class="block text-xs text-primary">{{ description(row) }}</span>
          <BaseButton
            :variant="row.requiresPmDecision && mayResolve ? 'primary' : 'ghost'"
            class="text-xs!"
            @click="$emit('inspect', row)"
          >
            {{ row.requiresPmDecision && mayResolve ? 'ثبت تصمیم' : 'جزئیات' }}<ChevronLeft :size="14" />
          </BaseButton>
        </template>
      </DataTable>
      <div class="grid gap-3 lg:hidden">
        <article v-for="row in rows" :key="row.id" class="grid gap-2 rounded-lg border p-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <strong class="text-sm">{{ row.material }}</strong>
            <StatusBadge :variant="status(row).tone">{{ status(row).label }}</StatusBadge>
          </div>
          <p class="text-muted">{{ row.activity }} · {{ row.place }}</p>
          <p>خروج {{ faNumber(row.issued) }} · مصرف {{ faNumber(row.reported) }} {{ row.unit }}</p>
          <b>{{ row.status === 'completed' ? 'تکمیل شده' : 'در حال اجرا' }} · اختلاف {{ difference(row) }}</b>
          <p v-if="row.resolution || row.status === 'in_progress'">{{ description(row) }}</p>
          <BaseButton
            :variant="row.requiresPmDecision && mayResolve ? 'primary' : 'outline'"
            @click="$emit('inspect', row)"
          >
            {{ row.requiresPmDecision && mayResolve ? 'ثبت تصمیم' : 'جزئیات' }}
          </BaseButton>
        </article>
      </div>
    </template>
  </BaseCard>
</template>
