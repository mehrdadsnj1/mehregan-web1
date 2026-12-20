<script setup lang="ts">
import { Calculator, FileCheck2, MinusCircle, Wallet } from 'lucide-vue-next'
import type { StatementMetrics } from '../../engines/billing'
import { fa, faRial } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import StatusBadge from '../ui/StatusBadge.vue'

defineProps<{ metrics: StatementMetrics; totalRows: number }>()
</script>
<template>
  <section class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
    <BaseCard class="flex items-start gap-3">
      <span class="rounded-lg bg-primary/10 p-2 text-primary"><Calculator :size="20" /></span>
      <div class="min-w-0 grid gap-1">
        <span class="text-xs text-muted">مجموع صورت‌وضعیت مجازی</span>
        <strong class="text-lg font-bold text-ink tabular-nums">{{ faRial(metrics.virtualTotalRial) }}</strong>
        <span class="text-[11px] text-muted tabular-nums">{{ fa(totalRows) }} ردیف تکمیل‌شده با ۳ تأیید</span>
      </div>
    </BaseCard>

    <BaseCard class="flex items-start gap-3">
      <span class="rounded-lg bg-accent/20 p-2 text-[#755721]"><FileCheck2 :size="20" /></span>
      <div class="min-w-0 grid gap-1">
        <span class="text-xs text-muted">مجموع صورت‌وضعیت واقعی (As-Built)</span>
        <strong class="text-lg font-bold text-ink tabular-nums">{{ faRial(metrics.actualTotalRial) }}</strong>
        <span class="text-[11px] text-muted tabular-nums">
          {{ fa(metrics.actualCount + metrics.discrepancyCount + metrics.finalizedCount) }} برداشت ثبت‌شده
          <template v-if="metrics.discrepancyCount"> · {{ fa(metrics.discrepancyCount) }} دارای اختلاف</template>
        </span>
      </div>
    </BaseCard>

    <BaseCard class="flex items-start gap-3">
      <span class="rounded-lg bg-danger/10 p-2 text-danger"><MinusCircle :size="20" /></span>
      <div class="min-w-0 grid gap-1">
        <span class="text-xs text-muted">جمع کسورات مغایرت مصالح (گام ۳.۷)</span>
        <strong class="text-lg font-bold text-danger tabular-nums">{{ faRial(metrics.deductionTotalRial) }}</strong>
        <span class="text-[11px] text-muted">ارجاعی از پایش مغایرت مدیر پروژه</span>
      </div>
    </BaseCard>

    <BaseCard
      class="flex items-start gap-3"
      :class="metrics.isContractorDebtor ? 'border-danger/60 bg-danger/5' : 'border-primary/40'"
    >
      <span
        class="rounded-lg p-2"
        :class="metrics.isContractorDebtor ? 'bg-danger/15 text-danger' : 'bg-success/10 text-success'"
      >
        <Wallet :size="20" />
      </span>
      <div class="min-w-0 grid gap-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-xs text-muted">خالص قابل پرداخت</span>
          <StatusBadge v-if="metrics.isContractorDebtor" variant="danger">مانده بدهکار پیمانکار</StatusBadge>
        </div>
        <strong
          class="text-lg font-bold tabular-nums"
          :class="metrics.isContractorDebtor ? 'text-danger' : 'text-primary'"
        >
          {{ faRial(metrics.netPayableRial) }}
        </strong>
        <span class="text-[11px] text-muted tabular-nums">{{ fa(metrics.finalizedCount) }} ردیف قفل‌شده</span>
      </div>
    </BaseCard>
  </section>
</template>
