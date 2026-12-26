<script setup lang="ts">
import { mediaSrc } from '../../services/mediaUrl'
import { ref } from 'vue'
import { Users, Image, ScanEye, Zap, ListChecks } from 'lucide-vue-next'
import type { ReportRow } from '../../composables/useApprovalsVariance'
import type { ReviewWorkspace } from '../../services/approvals'
import { taskStatusLabels, type DailyReportMedia } from '../../types/dailyReport'
import { fa, faNumber } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import DataTable from '../ui/DataTable.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import ApprovalTimeline from './ApprovalTimeline.vue'
import ReviewActions from './ReviewActions.vue'
defineProps<{ row: ReportRow; people: ReviewWorkspace['people']; mayReview: boolean }>()
defineEmits<{ inspect: [] }>()
const photo = ref<DailyReportMedia>()
const columns = [
  { slot: 'activity', label: 'فعالیت و مجری' },
  { slot: 'volume', label: 'حجم و محل اجرا' },
  { slot: 'state', label: 'وضعیت و اثر تأیید' },
]
</script>
<template>
  <BaseCard class="min-w-0 [&>div]:grid [&>div]:grid-cols-1 [&>div]:gap-4">
    <template #header>
      <span class="flex items-center gap-2"
        ><ListChecks :size="19" class="text-primary" />تأیید سه‌مرحله‌ای گزارش روزانه</span
      >
      <span class="text-sm text-muted"
        ><bdi dir="ltr">{{ fa(row.report.date) }}</bdi></span
      >
    </template>
    <ApprovalTimeline :report="row.report" :people="people" />
    <div class="grid gap-2">
      <h3 class="font-bold">بررسی فعالیت‌ها و اثر روی برنامه زمان‌بندی</h3>
      <DataTable :columns="columns" :rows="row.logs" class="rounded-lg border [&_td]:whitespace-normal">
        <template #activity="{ row: log }">
          <strong>{{ log.title }}</strong>
          <p class="mt-1 text-xs text-muted">{{ log.contractorName }}</p>
          <StatusBadge v-if="log.source === 'extra'" variant="gold">مازاد</StatusBadge>
        </template>
        <template #volume="{ row: log }">
          <b>{{ faNumber(log.quantity.value) }} {{ log.quantity.unit }}</b>
          <p class="mt-1 text-xs leading-5 text-muted">{{ log.place }}</p>
        </template>
        <template #state="{ row: log }">
          <StatusBadge :variant="log.status === 'completed' ? 'success' : 'neutral'">{{
            taskStatusLabels[log.status]
          }}</StatusBadge>
          <p v-if="log.billable" class="mt-1 flex items-center gap-1 text-xs text-primary">
            <Zap :size="13" />صورت‌وضعیت مجازی
          </p>
          <p v-if="log.unplanned" class="mt-1 text-xs text-muted">بدون تغییر در گانت</p>
        </template>
      </DataTable>
    </div>
    <div class="grid grid-cols-2 gap-3 text-xs">
      <div class="grid gap-2 rounded-lg border bg-canvas p-3">
        <b class="flex items-center gap-2"><Users :size="16" class="text-primary" />حضور و غیاب روز</b>
        <span
          >{{ fa(row.report.engineerIds.length) }} مهندس · {{ fa(row.report.attendance.length) }} نیروی کارگاه
          · {{ fa(row.workers) }} نیروی پیمانکار</span
        >
      </div>
      <div class="grid gap-2 rounded-lg border bg-canvas p-3">
        <b class="flex items-center gap-2"><Image :size="16" class="text-primary" />مستندات تصویری روز</b>
        <div v-if="row.report.media.length" class="flex flex-wrap gap-2">
          <BaseButton
            v-for="m in row.report.media"
            :key="m.id"
            variant="ghost"
            class="p-0!"
            aria-label="بزرگ‌نمایی تصویر"
            @click="photo = m"
          >
            <img class="h-10 w-14 rounded object-cover" :src="mediaSrc(m.imageUrl)" :alt="m.caption" />
          </BaseButton>
        </div>
        <span v-else class="text-muted">تصویری پیوست نشده است.</span>
      </div>
    </div>
    <BaseButton variant="outline" @click="$emit('inspect')"
      ><ScanEye :size="17" />بررسی جزئیات گزارش و تاریخچه تأیید</BaseButton
    >
    <ReviewActions v-if="mayReview" :report="row.report" />
    <BaseModal
      v-if="photo"
      :model-value="true"
      title="مستند تصویری کارگاه"
      @update:model-value="photo = undefined"
    >
      <img class="w-full rounded-lg" :src="mediaSrc(photo.imageUrl)" :alt="photo.caption" />
      <p class="mt-2">{{ photo.caption }}</p>
    </BaseModal>
  </BaseCard>
</template>
