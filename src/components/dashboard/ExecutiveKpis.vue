<script setup lang="ts">
import { AlarmClock, ArrowUpLeft, ChartNoAxesCombined, CircleAlert, WalletCards } from 'lucide-vue-next'
import type { DashboardData } from '../../services/dashboard'
import { fa, faRial } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import EmptyState from '../ui/EmptyState.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import { percent } from './format'

defineProps<{ data: DashboardData }>()
</script>
<template>
  <div class="flex flex-wrap gap-4 *:min-w-0 *:grow *:basis-full sm:*:basis-[calc(50%-0.5rem)] xl:*:basis-0">
    <BaseCard v-if="data.schedule?.progress">
      <h2><ChartNoAxesCombined /> پیشرفت فیزیکی کل</h2>
      <div class="flex items-center justify-between gap-2">
        <div>
          <strong class="text-3xl text-primary">{{ percent(data.schedule.progress.actual) }}</strong>
          <span class="ms-1 text-xs text-primary">واقعی</span>
          <p class="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <span class="size-2 rounded-full bg-accent" />برنامه {{ percent(data.schedule.progress.planned) }}
          </p>
        </div>
        <svg viewBox="0 0 80 80" class="size-[76px] -rotate-90" fill="none" aria-hidden="true">
          <circle cx="40" cy="40" r="34" stroke-width="7" class="stroke-surface" />
          <circle
            cx="40"
            cy="40"
            r="34"
            pathLength="100"
            stroke-width="7"
            class="stroke-primary"
            :stroke-dasharray="data.schedule.progress.actual + ' 100'"
          />
          <circle cx="40" cy="40" r="24" stroke-width="4" class="stroke-surface" />
          <circle
            cx="40"
            cy="40"
            r="24"
            pathLength="100"
            stroke-width="4"
            class="stroke-accent"
            :stroke-dasharray="data.schedule.progress.planned + ' 100'"
          />
        </svg>
      </div>
      <p class="mt-2 text-xs text-muted">موزون بر اساس مدت فعالیت‌ها</p>
    </BaseCard>
    <BaseCard v-if="data.schedule?.count">
      <h2>
        <AlarmClock /> وضعیت زمان‌بندی
        <RouterLink to="/gantt" aria-label="برنامه زمان‌بندی در گانت" class="ms-auto text-primary"
          ><ArrowUpLeft :size="17"
        /></RouterLink>
      </h2>
      <div class="flex flex-wrap items-center justify-between gap-1">
        <strong class="text-2xl">{{ fa(data.schedule.duration) }} <small class="text-xs">روز</small></strong>
        <StatusBadge :variant="data.schedule.version && !data.schedule.dirty ? 'success' : 'gold'">
          <template v-if="data.schedule.dirty">تغییرات ابلاغ‌نشده</template>
          <template v-else-if="data.schedule.version">ابلاغ نسخه {{ fa(data.schedule.version) }}</template>
          <template v-else>ابلاغ‌نشده</template>
        </StatusBadge>
      </div>
      <dl class="mt-3">
        <div>
          <dt>پایان پیش‌بینی‌شده</dt>
          <dd>
            <bdi dir="ltr">{{ fa(data.schedule.finish ?? '—') }}</bdi>
          </dd>
        </div>
        <div>
          <dt>فعالیت بحرانی</dt>
          <dd>{{ fa(data.schedule.critical) }}</dd>
        </div>
      </dl>
    </BaseCard>
    <BaseCard v-if="data.risks">
      <h2><CircleAlert class="text-warning!" /> موارد نیازمند اقدام</h2>
      <div class="flex items-baseline justify-between gap-2">
        <strong class="text-2xl">{{ fa(data.risks.total) }} <small class="text-xs">مورد</small></strong>
        <a href="#attention" class="text-xs font-medium text-primary">مشاهده کارتابل</a>
      </div>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <StatusBadge v-if="data.risks.stock !== null" variant="warning"
          >{{ fa(data.risks.stock) }} انبار</StatusBadge
        >
        <StatusBadge v-if="data.risks.variances !== null" variant="gold"
          >{{ fa(data.risks.variances) }} مغایرت</StatusBadge
        >
        <StatusBadge v-if="data.risks.purchases !== null">{{ fa(data.risks.purchases) }} خرید</StatusBadge>
      </div>
    </BaseCard>
    <BaseCard v-if="data.financial">
      <h2>
        <WalletCards /> خلاصه مالی پیمانکاران
        <RouterLink to="/statements" aria-label="صورت‌وضعیت پیمانکاران" class="ms-auto text-primary"
          ><ArrowUpLeft :size="17"
        /></RouterLink>
      </h2>
      <template
        v-if="data.financial.total || data.financial.deductionTotalRial || data.financial.unpricedDeductions"
      >
        <dl>
          <div>
            <dt>مجازی</dt>
            <dd>{{ faRial(data.financial.virtualTotalRial) }}</dd>
          </div>
          <div>
            <dt>واقعی</dt>
            <dd>{{ faRial(data.financial.actualTotalRial) }}</dd>
          </div>
          <div>
            <dt>کسر مصالح</dt>
            <dd>{{ faRial(data.financial.deductionTotalRial) }}</dd>
          </div>
          <div class="border-t pt-2">
            <dt>خالص پرداختی</dt>
            <dd :class="data.financial.isContractorDebtor ? 'text-danger' : 'text-primary'">
              {{ faRial(data.financial.netPayableRial) }}
            </dd>
          </div>
        </dl>
        <p
          v-if="data.financial.unpriced || data.financial.unpricedDeductions"
          class="mt-2 text-xs text-danger"
        >
          ردیف‌های بدون قیمت در جمع مبالغ لحاظ نشده‌اند.
        </p>
      </template>
      <EmptyState v-else class="py-1! text-xs [&>h2]:text-sm" title="هنوز صورت‌وضعیتی ثبت نشده">
        <RouterLink to="/statements" class="font-medium text-primary">مشاهده صورت‌وضعیت‌ها</RouterLink>
      </EmptyState>
    </BaseCard>
  </div>
</template>
<style scoped>
@reference "../../style.css";
h2 {
  @apply mb-4 flex items-center gap-2 font-bold;
}
h2 > svg {
  @apply size-[18px] text-primary;
}
dl {
  @apply grid gap-2 text-xs;
}
dl > div {
  @apply flex flex-wrap items-baseline justify-between gap-1;
}
dt {
  @apply text-muted;
}
dd {
  @apply font-bold;
}
</style>
