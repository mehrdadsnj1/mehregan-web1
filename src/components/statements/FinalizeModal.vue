<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Decimal } from 'decimal.js'
import { AlertTriangle, Lock } from 'lucide-vue-next'
import type { LineDecisionDraft } from '../../composables/useStatements'
import type { StatementRow } from '../../services/statements'
import { fa, faRial } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{
  rows: StatementRow[]
  decisionFor: (row: StatementRow) => LineDecisionDraft
  pending: boolean
}>()

const emit = defineEmits<{ confirm: [remarks: string] }>()
const remarks = ref('')

watch(open, (isOpen) => {
  if (isOpen) remarks.value = ''
})

const summary = computed(() => {
  let gross = new Decimal(0)
  let deductionTotal = new Decimal(0)
  const seenDeductions = new Set<string>()
  let unpricedCount = 0

  for (const row of props.rows) {
    const s = row.statement
    const draft = props.decisionFor(row)
    const rate = s.unitPriceRial ?? null
    const vol =
      draft.source === 'manual'
        ? draft.manualValue
        : draft.source === 'actual' && s.status !== 'virtual'
          ? s.actual.volume.value
          : s.virtual.volume.value
    if (rate !== null && Number.isFinite(vol) && vol >= 0) {
      gross = gross.plus(new Decimal(vol).times(rate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP))
    }
    for (const d of row.linkedDeductions) {
      if (d.isLocked) continue
      if (!d.isConfirmed) {
        unpricedCount++
      } else if (d.deduction && !seenDeductions.has(d.deduction.id)) {
        seenDeductions.add(d.deduction.id)
        deductionTotal = deductionTotal.plus(d.deduction.amountRial)
      }
    }
  }

  const net = gross.minus(deductionTotal)
  return {
    grossRial: gross.toNumber(),
    deductionRial: deductionTotal.toNumber(),
    netPayableRial: net.toNumber(),
    isDebtor: net.isNegative(),
    unpricedCount,
  }
})
</script>
<template>
  <BaseModal v-model="open" title="تأیید نهایی و قفل صورت‌وضعیت پیمانکار">
    <div class="grid gap-3 text-sm">
      <p class="text-xs text-muted">
        پس از تأیید نهایی، {{ fa(rows.length) }} ردیف انتخاب‌شده و کسورات مصالح مرتبط قفل شده و غیرقابل ویرایش می‌شوند.
      </p>

      <div
        v-if="summary.unpricedCount > 0"
        class="flex items-start gap-2 rounded-lg border border-warning bg-warning/15 p-3 text-xs text-[#884900]"
      >
        <AlertTriangle :size="18" class="shrink-0 mt-0.5" />
        <div>
          <strong>هشدار کسورات تعیین‌مبلغ‌نشده:</strong>
          برای این صورت‌وضعیت {{ fa(summary.unpricedCount) }} حکم کسر مصالح از گام ۳.۷ بدون مبلغ ریالی تأییدشده وجود دارد. در صورت ادامه، این موارد بدون کسر مالی در این مرحله باقی می‌مانند.
        </div>
      </div>

      <div class="grid gap-1.5 rounded-lg border bg-surface/60 p-3 text-xs tabular-nums">
        <div class="flex justify-between">
          <span class="text-muted">مبلغ ناخالص انتخابی:</span>
          <strong>{{ faRial(summary.grossRial) }}</strong>
        </div>
        <div class="flex justify-between">
          <span class="text-muted">کسورات مغایرت مصالح (تأییدشده):</span>
          <strong class="text-danger">{{ faRial(summary.deductionRial) }}</strong>
        </div>
        <div class="flex items-center justify-between border-t pt-2">
          <span class="font-semibold text-ink">خالص قابل پرداخت نهایی:</span>
          <div class="flex items-center gap-1.5">
            <StatusBadge v-if="summary.isDebtor" variant="danger">مانده بدهکار پیمانکار</StatusBadge>
            <strong :class="summary.isDebtor ? 'text-danger' : 'text-primary'">
              {{ faRial(summary.netPayableRial) }}
            </strong>
          </div>
        </div>
      </div>

      <label class="grid gap-1 text-xs text-muted">
        توضیحات تصویب مدیر پروژه (اختیاری)
        <textarea
          v-model="remarks"
          rows="2"
          class="w-full rounded border bg-card px-3 py-2 text-sm text-ink"
          placeholder="شرح دستور پرداخت یا ملاحظات تطابق..."
        />
      </label>

      <div class="flex justify-end gap-2 pt-1">
        <BaseButton variant="ghost" @click="open = false">انصراف</BaseButton>
        <BaseButton variant="primary" :disabled="pending" @click="$emit('confirm', remarks)">
          <Lock :size="15" />
          <span>تأیید نهایی و قفل صورت‌وضعیت</span>
        </BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
