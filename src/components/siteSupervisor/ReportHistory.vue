<script setup lang="ts">
import { computed } from 'vue'
import { editable, stages } from '../../engines/dailyReportRules'
import type { DailyReport } from '../../types/dailyReport'
import type { DailyWorkspace } from '../../services/dailyReports'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import EmptyState from '../ui/EmptyState.vue'
const props = defineProps<{ data: DailyWorkspace; editorId: string }>()
defineEmits<{ inspect: [r: DailyReport]; edit: [r: DailyReport] }>()
const filter = defineModel<string>({ required: true })
const rows = computed(() =>
  props.data.reports.filter(
    (r) =>
      !filter.value ||
      (filter.value === 'submitted'
        ? ['submitted', 'fieldApproved'].includes(r.review.status)
        : r.review.status === 'draft'),
  ),
)
</script>
<template>
  <BaseCard>
    <template #header>گزارش‌های پروژه</template>
    <template #actions
      ><BaseSelect
        v-model="filter"
        aria-label="فیلتر تاریخچه"
        :options="[
          { value: '', label: 'همه گزارش‌ها' },
          { value: 'submitted', label: 'در انتظار تأیید' },
          { value: 'drafts', label: 'پیش‌نویس‌ها' },
        ]"
    /></template>
    <article
      v-for="r in rows"
      :key="r.id"
      class="flex flex-wrap items-center gap-3 border-b py-4 last:border-0"
    >
      <b
        >{{ r.dayOfWeek }} <bdi dir="ltr">{{ fa(r.date) }}</bdi></b
      >
      <StatusBadge :variant="stages[r.review.status].tone">{{ stages[r.review.status].label }}</StatusBadge>
      <span class="text-xs text-muted"
        >{{ fa(r.taskLogs.length) }} فعالیت · {{ fa(r.media.length) }} تصویر ·
        {{ fa(r.review.approvals.length) }} از ۳ تأیید</span
      >
      <div class="ms-auto flex gap-2">
        <BaseButton
          v-if="editorId && r.supervisorId === editorId && editable(r.review)"
          @click="$emit('edit', r)"
          >ویرایش</BaseButton
        >
        <BaseButton variant="outline" @click="$emit('inspect', r)">مشاهده جزئیات</BaseButton>
      </div>
      <p v-if="r.review.status === 'returned'" class="w-full text-danger">{{ r.review.remarks }}</p>
    </article>
    <EmptyState v-if="!rows.length" title="گزارشی با این وضعیت وجود ندارد" />
  </BaseCard>
</template>
