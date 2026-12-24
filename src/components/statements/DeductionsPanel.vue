<script setup lang="ts">
import { reactive } from 'vue'
import { AlertTriangle, Check, Lock } from 'lucide-vue-next'
import type { DeductionRow } from '../../services/statements'
import { fa, faNumber, faRial } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const props = defineProps<{
  deductions: DeductionRow[]
  canEdit: boolean
  pending: boolean
}>()

const emit = defineEmits<{
  save: [payload: { varianceDecisionId: string; amountRial: number }]
}>()

const amounts = reactive<Record<string, number>>({})

function draftAmount(row: DeductionRow) {
  if (amounts[row.varianceDecisionId] === undefined) {
    amounts[row.varianceDecisionId] = row.amountRial ?? 0
  }
  return amounts[row.varianceDecisionId]!
}

function submit(row: DeductionRow) {
  const value = Math.round(draftAmount(row))
  if (!Number.isSafeInteger(value) || value < 0) return
  emit('save', { varianceDecisionId: row.varianceDecisionId, amountRial: value })
}
</script>
<template>
  <BaseCard class="grid gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <AlertTriangle :size="18" class="text-danger" />
        <h2 class="text-sm font-bold text-ink">کسورات مغایرت مصالح (ارجاعی از گام ۳.۷)</h2>
      </div>
      <StatusBadge :variant="deductions.length ? 'warning' : 'neutral'">
        {{ fa(deductions.length) }} مورد ارجاع‌شده
      </StatusBadge>
    </div>

    <p v-if="!deductions.length" class="rounded-md bg-surface px-3 py-2 text-xs text-muted">
      هیچ حکم «کسر از صورت‌وضعیت پیمانکار» در کارتابل مغایرت مصالح برای محدوده فعلی ثبت نشده است.
    </p>

    <div v-else class="grid gap-2">
      <article
        v-for="row in deductions"
        :key="row.varianceDecisionId"
        class="grid gap-2 rounded-lg border border-s-4 border-s-danger bg-canvas/50 p-3 md:grid-cols-[1fr_auto] md:items-center"
      >
        <div class="grid gap-1">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-sm text-ink">{{ row.activityName }} — {{ row.materialName }}</strong>
            <StatusBadge variant="neutral">{{ row.contractorName }}</StatusBadge>
            <StatusBadge variant="neutral">{{ fa(row.placeLabel) }}</StatusBadge>
            <StatusBadge v-if="row.isLocked" variant="success">
              <Lock :size="12" /> قفل‌شده در صورت‌وضعیت نهایی
            </StatusBadge>
            <StatusBadge v-else-if="row.isConfirmed" variant="primary">مبلغ تأییدشده</StatusBadge>
            <StatusBadge v-else variant="danger">در انتظار ثبت مبلغ کسر</StatusBadge>
          </div>
          <p class="text-xs text-muted tabular-nums">
            خروجی انبار: {{ faNumber(row.issued) }} {{ row.unit }} · مصرف گزارش‌شده: {{ faNumber(row.reported) }}
            {{ row.unit }} · اختلاف: <strong class="text-danger">{{ faNumber(row.variance) }} {{ row.unit }}</strong>
            · تاریخ ممیزی: {{ fa(row.through) }}
          </p>
          <p class="text-xs text-ink/85">حکم مدیر پروژه ({{ row.pmName }}): {{ row.explanation }}</p>
        </div>

        <div class="flex flex-wrap items-center gap-2 md:justify-end">
          <template v-if="canEdit && !row.isLocked">
            <div class="w-44">
              <BaseNumber
                :model-value="draftAmount(row)"
                label="مبلغ کسر (ریال)"
                integer
                @update:model-value="(v) => (amounts[row.varianceDecisionId] = v)"
              />
            </div>
            <BaseButton
              variant="outline"
              :disabled="pending || !Number.isSafeInteger(draftAmount(row)) || draftAmount(row) < 0"
              @click="submit(row)"
            >
              <Check :size="15" />
              <span>{{ row.isConfirmed ? 'بروزرسانی مبلغ' : 'تأیید مبلغ کسر' }}</span>
            </BaseButton>
          </template>
          <div v-else class="text-end">
            <div class="text-xs text-muted">مبلغ کسر</div>
            <strong class="text-sm font-bold text-danger tabular-nums">
              {{ row.amountRial !== null ? faRial(row.amountRial) : 'ثبت‌نشده' }}
            </strong>
          </div>
        </div>
      </article>
    </div>
  </BaseCard>
</template>
