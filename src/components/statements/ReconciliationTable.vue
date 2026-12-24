<script setup lang="ts">
import { CheckCircle2, Eye, FilePenLine, Lock } from 'lucide-vue-next'
import type { LineDecisionDraft } from '../../composables/useStatements'
import type { StatementRow } from '../../services/statements'
import type { StatementStage } from '../../engines/billing'
import { fa, faNumber, faRial } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import EmptyState from '../ui/EmptyState.vue'
import StatusBadge from '../ui/StatusBadge.vue'

defineProps<{
  rows: StatementRow[]
  showRial: boolean
  canEditAsBuilt: boolean
  canFinalize: boolean
  decisionFor: (row: StatementRow) => LineDecisionDraft
}>()

defineEmits<{
  inspect: [row: StatementRow]
  finalizeRow: [row: StatementRow]
}>()

const badgeMeta: Record<StatementStage, { label: string; variant: 'neutral' | 'primary' | 'warning' | 'success' }> = {
  virtual: { label: 'در انتظار برداشت', variant: 'neutral' },
  actual: { label: 'برداشت منطبق', variant: 'primary' },
  discrepancy: { label: 'دارای اختلاف', variant: 'warning' },
  finalApproved: { label: 'تأیید نهایی و قفل‌شده', variant: 'success' },
}

const sourceOptions = [
  { key: 'virtual' as const, label: 'مجازی' },
  { key: 'actual' as const, label: 'واقعی' },
  { key: 'manual' as const, label: 'دستی' },
]

function varianceLabel(row: StatementRow) {
  if (!row.variance) return '—'
  const sign = row.variance.volume.value > 0 ? '+' : row.variance.volume.value < 0 ? '−' : ''
  const abs = Math.abs(row.variance.volume.value)
  const pct =
    row.variance.percent !== null ? ` (${sign}${faNumber(Math.abs(Number(row.variance.percent.toFixed(1))))}٪)` : ''
  return `${sign}${faNumber(abs)} ${row.variance.volume.unit}${pct}`
}
</script>
<template>
  <BaseCard class="grid gap-3 p-0! overflow-hidden">
    <div class="flex items-center justify-between border-b px-4 py-3">
      <h2 class="text-sm font-bold text-ink">تطابق ردیف به ردیف صورت‌وضعیت مجازی و واقعی</h2>
      <span class="text-xs text-muted tabular-nums">{{ fa(rows.length) }} ردیف</span>
    </div>

    <div v-if="!rows.length" class="p-4">
      <EmptyState title="ردیفی برای نمایش وجود ندارد" description="با تکمیل فعالیت‌ها و ثبت ۳ تأیید در کارتابل بررسی، ردیف‌های صورت‌وضعیت مجازی به‌صورت خودکار اینجا ایجاد می‌شوند." />
    </div>

    <!-- Desktop Table -->
    <div v-else class="hidden overflow-x-auto lg:block">
      <table class="w-full border-collapse text-start text-sm">
        <thead class="bg-surface text-xs text-muted">
          <tr>
            <th class="p-3 text-start">فعالیت و محل اجرا</th>
            <th class="p-3 text-start">صورت‌وضعیت مجازی</th>
            <th class="p-3 text-start">برداشت واقعی (دفتر فنی)</th>
            <th class="p-3 text-start">اختلاف</th>
            <th class="p-3 text-start">وضعیت / انتخاب مدیر پروژه</th>
            <th class="p-3 text-end">عملیات</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.statement.id"
            class="border-t transition hover:bg-canvas/40"
            :class="row.stage === 'discrepancy' && 'border-s-4 border-s-accent bg-accent/5'"
          >
            <td class="p-3 align-top">
              <div class="font-semibold text-ink">{{ row.activityName }}</div>
              <div class="text-xs text-muted">{{ fa(row.placeLabel) }} · {{ row.contractorName }}</div>
              <div class="mt-1 flex flex-wrap gap-1">
                <StatusBadge variant="neutral">{{ fa(row.wbsCode) }}</StatusBadge>
                <StatusBadge v-if="row.linkedDeductions.length" variant="danger">
                  {{ fa(row.linkedDeductions.length) }} کسر مصالح
                </StatusBadge>
              </div>
            </td>
            <td class="p-3 align-top tabular-nums">
              <div class="font-semibold text-ink">
                {{ faNumber(row.statement.virtual.volume.value) }} {{ row.statement.virtual.volume.unit }}
              </div>
              <div v-if="showRial" class="text-xs text-muted">{{ faRial(row.statement.virtual.amountRial) }}</div>
            </td>
            <td class="p-3 align-top tabular-nums">
              <template v-if="row.statement.status !== 'virtual'">
                <div class="font-semibold text-ink">
                  {{ faNumber(row.statement.actual.volume.value) }} {{ row.statement.actual.volume.unit }}
                </div>
                <div v-if="showRial" class="text-xs text-muted">{{ faRial(row.statement.actual.amountRial) }}</div>
                <div v-if="row.statement.actual.sheetNumber" class="text-[11px] text-muted">
                  برگه: {{ row.statement.actual.sheetNumber }}
                </div>
              </template>
              <span v-else class="text-xs text-muted">ثبت نشده</span>
            </td>
            <td class="p-3 align-top tabular-nums">
              <template v-if="row.variance">
                <div
                  class="font-semibold"
                  :class="
                    row.variance.volume.value > 0
                      ? 'text-warning'
                      : row.variance.volume.value < 0
                        ? 'text-danger'
                        : 'text-success'
                  "
                >
                  {{ varianceLabel(row) }}
                </div>
                <div v-if="showRial && row.variance.amountRial !== null" class="text-xs text-muted">
                  {{ faRial(row.variance.amountRial) }}
                </div>
              </template>
              <span v-else class="text-xs text-muted">—</span>
            </td>
            <td class="p-3 align-top">
              <div class="grid gap-1.5">
                <StatusBadge :variant="badgeMeta[row.stage].variant">
                  <Lock v-if="row.stage === 'finalApproved'" :size="12" />
                  {{ badgeMeta[row.stage].label }}
                </StatusBadge>
                <div v-if="canFinalize && row.statement.status === 'actual'" class="flex flex-wrap items-center gap-1">
                  <button
                    v-for="opt in sourceOptions"
                    :key="opt.key"
                    type="button"
                    class="rounded border px-2 py-0.5 text-xs transition"
                    :class="
                      decisionFor(row).source === opt.key
                        ? 'border-primary bg-primary text-white'
                        : 'bg-card text-muted hover:text-ink'
                    "
                    @click="decisionFor(row).source = opt.key"
                  >
                    {{ opt.label }}
                  </button>
                  <div v-if="decisionFor(row).source === 'manual'" class="mt-1 w-28">
                    <BaseNumber
                      :model-value="decisionFor(row).manualValue"
                      label="حجم دستی"
                      @update:model-value="(v) => (decisionFor(row).manualValue = v)"
                    />
                  </div>
                </div>
                <div v-else-if="row.statement.status === 'finalApproved'" class="text-[11px] text-muted tabular-nums">
                  خالص نهایی: {{ faRial(row.lineNetPayableRial) }}
                </div>
              </div>
            </td>
            <td class="p-3 text-end align-top">
              <div class="flex flex-wrap justify-end gap-1.5">
                <BaseButton
                  v-if="canEditAsBuilt && row.statement.status !== 'finalApproved'"
                  variant="outline"
                  @click="$emit('inspect', row)"
                >
                  <FilePenLine :size="15" />
                  <span>{{ row.statement.status === 'virtual' ? 'ثبت برداشت' : 'ویرایش برداشت' }}</span>
                </BaseButton>
                <BaseButton v-else variant="ghost" @click="$emit('inspect', row)">
                  <Eye :size="15" />
                  <span>جزئیات</span>
                </BaseButton>
                <BaseButton
                  v-if="canFinalize && row.statement.status === 'actual'"
                  variant="primary"
                  @click="$emit('finalizeRow', row)"
                >
                  <CheckCircle2 :size="15" />
                  <span>تأیید نهایی</span>
                </BaseButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Mobile Stacked Cards -->
    <div v-if="rows.length" class="grid gap-2.5 p-3 lg:hidden">
      <article
        v-for="row in rows"
        :key="row.statement.id"
        class="grid gap-2.5 rounded-lg border bg-card p-3"
        :class="row.stage === 'discrepancy' && 'border-s-4 border-s-accent'"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="font-bold text-ink">{{ row.activityName }}</div>
            <div class="text-xs text-muted">{{ fa(row.placeLabel) }} · {{ row.contractorName }}</div>
          </div>
          <StatusBadge :variant="badgeMeta[row.stage].variant">{{ badgeMeta[row.stage].label }}</StatusBadge>
        </div>
        <div class="grid grid-cols-2 gap-2 rounded-md bg-surface/60 p-2 text-xs tabular-nums">
          <div>
            <span class="text-muted">مجازی:</span>
            <div class="font-semibold text-ink">
              {{ faNumber(row.statement.virtual.volume.value) }} {{ row.statement.virtual.volume.unit }}
            </div>
            <div v-if="showRial" class="text-muted">{{ faRial(row.statement.virtual.amountRial) }}</div>
          </div>
          <div>
            <span class="text-muted">واقعی (As-Built):</span>
            <div class="font-semibold text-ink">
              <template v-if="row.statement.status !== 'virtual'">
                {{ faNumber(row.statement.actual.volume.value) }} {{ row.statement.actual.volume.unit }}
              </template>
              <template v-else>ثبت نشده</template>
            </div>
            <div v-if="showRial && row.statement.status !== 'virtual'" class="text-muted">
              {{ faRial(row.statement.actual.amountRial) }}
            </div>
          </div>
        </div>
        <div v-if="row.variance" class="text-xs tabular-nums">
          اختلاف: <strong>{{ varianceLabel(row) }}</strong>
        </div>
        <div class="flex flex-wrap justify-end gap-2 border-t pt-2">
          <BaseButton variant="outline" @click="$emit('inspect', row)">
            {{ canEditAsBuilt && row.statement.status !== 'finalApproved' ? 'ثبت / ویرایش برداشت' : 'جزئیات' }}
          </BaseButton>
          <BaseButton
            v-if="canFinalize && row.statement.status === 'actual'"
            variant="primary"
            @click="$emit('finalizeRow', row)"
          >
            تأیید نهایی
          </BaseButton>
        </div>
      </article>
    </div>
  </BaseCard>
</template>
