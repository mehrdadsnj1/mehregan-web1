<script setup lang="ts">
import { CheckCheck } from 'lucide-vue-next'
import type { StatementMetrics } from '../../engines/billing'
import { fa, faRial } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import StatusBadge from '../ui/StatusBadge.vue'

defineProps<{
  metrics: StatementMetrics
  canFinalize: boolean
  batchCount: number
  pending: boolean
}>()

defineEmits<{ finalizeBatch: [] }>()
</script>
<template>
  <BaseCard class="sticky bottom-2 z-10 border-primary/30 bg-card/95 shadow-md backdrop-blur-xs">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="grid grid-cols-2 gap-x-5 gap-y-1 text-xs sm:flex sm:flex-wrap sm:items-center tabular-nums">
        <div>
          <span class="text-muted">مجازی: </span>
          <strong class="text-ink">{{ faRial(metrics.virtualTotalRial) }}</strong>
        </div>
        <div>
          <span class="text-muted">واقعی: </span>
          <strong class="text-ink">{{ faRial(metrics.actualTotalRial) }}</strong>
        </div>
        <div>
          <span class="text-muted">کسورات: </span>
          <strong class="text-danger">{{ faRial(metrics.deductionTotalRial) }}</strong>
        </div>
        <div class="flex items-center gap-1.5">
          <span class="text-muted">خالص قابل پرداخت: </span>
          <strong :class="metrics.isContractorDebtor ? 'text-danger' : 'text-primary'">
            {{ faRial(metrics.netPayableRial) }}
          </strong>
          <StatusBadge v-if="metrics.isContractorDebtor" variant="danger">مانده بدهکار پیمانکار</StatusBadge>
        </div>
      </div>

      <div v-if="canFinalize" class="flex items-center gap-2">
        <BaseButton
          variant="primary"
          :disabled="pending || !batchCount"
          @click="$emit('finalizeBatch')"
        >
          <CheckCheck :size="16" />
          <span>
            {{ batchCount ? `تأیید نهایی دسته‌ای (${fa(batchCount)} ردیف)` : 'ردیف آماده تأیید یک پیمانکار انتخاب کنید' }}
          </span>
        </BaseButton>
      </div>
    </div>
  </BaseCard>
</template>
