<script setup lang="ts">
import { Building2, CalendarDays } from 'lucide-vue-next'
import { useDashboard } from '../composables/useDashboard'
import { fa } from '../utils/persian'
import BaseButton from '../components/ui/BaseButton.vue'
import BaseCard from '../components/ui/BaseCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import ExecutiveKpis from '../components/dashboard/ExecutiveKpis.vue'
import FloorProgress from '../components/dashboard/FloorProgress.vue'
import ProjectBreakdown from '../components/dashboard/ProjectBreakdown.vue'
import AttentionCenter from '../components/dashboard/AttentionCenter.vue'
import CriticalPath from '../components/dashboard/CriticalPath.vue'
import TeamActivity from '../components/dashboard/TeamActivity.vue'
const { data, online, enabled, error, retry } = useDashboard()
</script>
<template>
  <EmptyState v-if="!enabled" title="پروژه‌ای برای نمایش در دسترس نیست">
    عضویت و دسترسی خود را در پروفایل بررسی کنید.
    <BaseButton @click="$router.push('/profile')">پروفایل کاربری</BaseButton>
  </EmptyState>
  <EmptyState v-else-if="error" :title="error.message">
    <BaseButton @click="retry()">تلاش دوباره</BaseButton>
  </EmptyState>
  <div
    v-else-if="data"
    :key="data.projectId"
    class="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 pb-12 tabular-nums wrap-anywhere"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="flex items-center gap-2 font-bold">
        <Building2 :size="17" class="text-primary" />{{ fa(data.name) }}
      </h2>
      <span class="flex items-center gap-2 text-xs text-muted"
        ><CalendarDays :size="15" />تاریخ عملیاتی <bdi dir="ltr">{{ fa(data.today) }}</bdi></span
      >
    </div>
    <ExecutiveKpis v-if="data.schedule?.count || data.risks || data.financial" :data="data" />
    <BaseCard v-if="data.schedule && !data.schedule.progress">
      <EmptyState class="py-4!" title="برنامه‌ای برای محاسبه پیشرفت وجود ندارد">
        برای محاسبه پیشرفت، فعالیت‌های مدت‌دار را در برنامه پروژه ثبت کنید.
        <BaseButton v-if="data.canSetup" @click="$router.push('/project')">تعریف پروژه</BaseButton>
        <BaseButton v-else @click="$router.push('/gantt')">مشاهده گانت</BaseButton>
      </EmptyState>
    </BaseCard>
    <BaseCard v-if="data.hasReports === false">
      <EmptyState
        class="py-2! sm:flex sm:items-center sm:justify-between"
        title="هنوز گزارش روزانه‌ای ارسال نشده"
      >
        <BaseButton variant="outline" @click="$router.push('/daily')">گزارش روزانه کارگاه</BaseButton>
      </EmptyState>
    </BaseCard>
    <div
      v-if="data.schedule?.count || data.financial?.total"
      class="grid grid-cols-1 gap-4"
      :class="data.schedule?.progress && 'xl:grid-cols-2'"
    >
      <FloorProgress
        v-if="data.schedule?.progress"
        :floors="data.schedule.floors"
        :project-id="data.projectId"
      />
      <ProjectBreakdown :data="data" />
    </div>
    <div
      v-if="data.actions || data.schedule?.count"
      class="grid grid-cols-1 items-start gap-4"
      :class="!!data.actions && !!data.schedule?.count && 'xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'"
    >
      <AttentionCenter v-if="data.actions" :actions="data.actions" />
      <CriticalPath v-if="data.schedule?.count" :schedule="data.schedule" :project-id="data.projectId" />
    </div>
    <TeamActivity :online="online" :events="data.events" />
  </div>
  <p v-else role="status" class="p-6 text-center text-muted">در حال دریافت اطلاعات پروژه…</p>
</template>
