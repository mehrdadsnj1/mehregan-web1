<script setup lang="ts">
import { computed } from 'vue'
import type { ReviewWorkspace } from '../../services/approvals'
import type { ReportRow } from '../../composables/useApprovalsVariance'
import { consumptionPreview } from '../../engines/approvalRules'
import { fa, faNumber } from '../../utils/persian'
import BaseDrawer from '../ui/BaseDrawer.vue'
import BaseCard from '../ui/BaseCard.vue'
import ReportSummary from '../siteSupervisor/ReportSummary.vue'
import ApprovalTimeline from './ApprovalTimeline.vue'
import ReviewActions from './ReviewActions.vue'
const props = defineProps<{ row: ReportRow; data: ReviewWorkspace; mayReview: boolean }>()
const open = defineModel<boolean>({ required: true })
const balances = computed(() => consumptionPreview(props.data, props.row.report))
</script>
<template>
  <BaseDrawer v-model="open" title="بررسی جزئیات گزارش و تاریخچه تأیید">
    <div class="grid grid-cols-1 gap-4 wrap-anywhere">
      <ReportSummary :report="row.report" :data="data" full>
        <template #timeline>
          <b
            >{{ row.report.dayOfWeek }} <bdi dir="ltr">{{ fa(row.report.date) }}</bdi> · {{ row.author }}</b
          >
          <ApprovalTimeline expanded :report="row.report" :people="data.people" />
          <BaseCard>
            <template #header>خروج انبار و مصرف تا روز گزارش</template>
            <div class="grid gap-3 text-xs">
              <p v-if="row.report.review.status === 'returned'" class="text-muted">
                پیش‌نمایش با احتساب گزارش برگشتی
              </p>
              <p v-if="!balances.length">سند خروج یا مصرفی وجود ندارد.</p>
              <div v-for="(b, i) in balances" :key="i" class="grid gap-2 border-b pb-2 last:border-0">
                <b>{{ b.material }} · {{ b.unit }}</b>
                <span class="text-muted">{{ b.activity }}</span>
                <div class="flex flex-wrap gap-2">
                  <span>خروج {{ faNumber(b.issued) }}</span>
                  <span>مصرف روز {{ faNumber(b.daily) }}</span>
                  <span>تجمعی {{ faNumber(b.reported) }}</span>
                  <b :class="b.remaining < 0 ? 'text-danger' : 'text-primary'"
                    >مانده {{ faNumber(b.remaining) }}</b
                  >
                </div>
              </div>
            </div>
          </BaseCard>
        </template>
      </ReportSummary>
      <ReviewActions v-if="mayReview" :report="row.report" @done="open = false" />
    </div>
  </BaseDrawer>
</template>
