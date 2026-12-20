<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ClipboardList } from 'lucide-vue-next'
import { useSiteSupervisor } from '../composables/useSiteSupervisor'
import { useAuth } from '../stores/auth'
import { fa } from '../utils/persian'
import BaseTabs from '../components/ui/BaseTabs.vue'
import BaseCard from '../components/ui/BaseCard.vue'
import BaseDrawer from '../components/ui/BaseDrawer.vue'
import BaseButton from '../components/ui/BaseButton.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import DailyControlBar from '../components/siteSupervisor/DailyControlBar.vue'
import DailyKpis from '../components/siteSupervisor/DailyKpis.vue'
import ActivityCard from '../components/siteSupervisor/ActivityCard.vue'
import ActivityFilters from '../components/siteSupervisor/ActivityFilters.vue'
import ReportHistory from '../components/siteSupervisor/ReportHistory.vue'
import ReportSummary from '../components/siteSupervisor/ReportSummary.vue'
import DailyDetails from '../components/siteSupervisor/DailyDetails.vue'
import ProgressDrawer from '../components/siteSupervisor/ProgressDrawer.vue'
import ExtraActivityModal from '../components/siteSupervisor/ExtraActivityModal.vue'
const {
  data,
  error,
  report,
  canEdit,
  canSend,
  filters,
  tab,
  limit,
  blocked,
  visible,
  kpis,
  history,
  focus,
  editor,
  edit,
  save,
  select,
  pending,
  notice,
} = useSiteSupervisor()
const auth = useAuth()
const inspecting = ref('')
const details = computed(() => data.value?.reports.find((r) => r.id === inspecting.value))
const editorId = computed(() =>
  auth.role === 'siteSupervisor' && auth.can('dailyReports.update') ? auth.userId : '',
)
const tabs = [
  { value: 'tasks', label: 'فعالیت‌ها' },
  { value: 'daily', label: 'جزئیات روز' },
  { value: 'history', label: 'تاریخچه گزارش‌ها' },
]
watch(
  () => auth.actor,
  () => (inspecting.value = ''),
)
</script>
<template>
  <EmptyState v-if="error" :title="error.message" />
  <div v-else-if="data && report" class="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 pb-14 wrap-anywhere">
    <DailyControlBar
      :report="report"
      :today="data.today"
      :can-edit="canEdit"
      :can-send="canSend"
      :disabled="pending || !!blocked || !report.taskLogs.length"
      @date="select"
      @extra="edit('extra')"
      @submit="save(report, true)"
    />
    <div
      v-if="report.review.status === 'returned'"
      role="alert"
      class="rounded-lg border border-danger/30 bg-danger/5 p-3 text-danger"
    >
      <b>نیازمند اصلاح</b> · {{ report.review.remarks }}
    </div>
    <p v-if="blocked && canEdit" role="alert" class="rounded-md bg-danger/10 p-3 text-danger">
      {{ blocked.title }} · {{ blocked.place }} · {{ blocked.state.check.reason }}
    </p>
    <p v-if="notice && !editor" role="alert" class="text-danger">{{ notice }}</p>
    <DailyKpis :values="kpis" @focus="focus" />
    <BaseTabs v-model="tab" class="gap-1! sm:gap-4!" :tabs="tabs" @update:model-value="history = ''" />
    <ReportHistory
      v-if="tab === 'history'"
      v-model="history"
      :data="data"
      :editor-id="editorId"
      @inspect="inspecting = $event.id"
      @edit="select($event.date)"
    />
    <div
      v-else
      class="grid grid-cols-1 items-start gap-5"
      :class="tab === 'tasks' ? 'xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)]' : 'mx-auto w-full max-w-2xl'"
    >
      <BaseCard v-if="tab === 'tasks'" class="min-w-0 [&>div]:p-3 sm:[&>div]:p-5">
        <template #header>
          <span class="flex items-center gap-2"
            ><ClipboardList :size="19" class="text-primary" />فعالیت پیمانکاران و دستور کار روز</span
          >
          <span class="text-xs font-normal text-muted">{{ fa(visible.length) }} فعالیت</span>
        </template>
        <div class="grid grid-cols-1 gap-4">
          <ActivityFilters v-model="filters" :places="data.places" />
          <ActivityCard
            v-for="row in visible.slice(0, limit)"
            :key="row.log.taskId"
            :row="row"
            :can-edit="canEdit"
            @edit="edit('task', row)"
          />
          <BaseButton v-if="visible.length > limit" variant="outline" @click="limit += 8"
            >نمایش فعالیت‌های بیشتر</BaseButton
          >
          <EmptyState v-if="!visible.length" title="فعالیتی با این مشخصات یافت نشد." />
        </div>
      </BaseCard>
      <ReportSummary
        :class="tab === 'tasks' && 'max-xl:hidden'"
        :data="data"
        :report="report"
        :can-edit="canEdit"
        @edit="edit('details')"
        @inspect="inspecting = report.id"
      />
    </div>
    <BaseDrawer
      v-if="details"
      :model-value="true"
      :title="'گزارش ' + fa(details.date)"
      @update:model-value="inspecting = ''"
    >
      <p v-if="details.review.status === 'returned'" class="mb-3 text-danger">{{ details.review.remarks }}</p>
      <ReportSummary :data="data" :report="details" full />
    </BaseDrawer>
    <template v-if="canEdit && editor">
      <DailyDetails
        v-if="editor.kind === 'details'"
        :draft="editor.draft"
        :data="data"
        :pending="pending"
        :error="notice"
        @save="save"
        @close="editor = undefined"
      />
      <component
        :is="editor.kind === 'extra' ? ExtraActivityModal : ProgressDrawer"
        v-else-if="editor.log"
        :data="data"
        :draft="editor.draft"
        :log="editor.log"
        :can-send="canSend"
        :error="notice"
        :pending="pending"
        @save="save"
        @close="editor = undefined"
      />
    </template>
  </div>
</template>
