<script setup lang="ts">
import { useApprovalsVariance } from '../composables/useApprovalsVariance'
import ReviewToolbar from '../components/approvals/ReviewToolbar.vue'
import ReportQueue from '../components/approvals/ReportQueue.vue'
import ReportPanel from '../components/approvals/ReportPanel.vue'
import ReportDrawer from '../components/approvals/ReportDrawer.vue'
import VarianceTable from '../components/approvals/VarianceTable.vue'
import VarianceDecisionModal from '../components/approvals/VarianceDecisionModal.vue'
import EmptyState from '../components/ui/EmptyState.vue'
const {
  data,
  error,
  tab,
  filter,
  floors,
  kpis,
  reports,
  current,
  variances,
  focus,
  select,
  inspecting,
  decision,
  mayReview,
  mayResolve,
} = useApprovalsVariance()
</script>
<template>
  <EmptyState v-if="error" :title="error.message" />
  <div
    v-else-if="data"
    class="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 pb-14 tabular-nums wrap-anywhere"
  >
    <ReviewToolbar v-model:tab="tab" v-model:filter="filter" :kpis="kpis" :floors="floors" @focus="focus" />
    <template v-if="tab === 'reports'">
      <div
        v-if="current"
        class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(245px,1fr)_minmax(0,2fr)]"
      >
        <ReportQueue :rows="reports" :selected="current.id" @select="select" />
        <ReportPanel
          class="max-lg:hidden"
          :key="current.id + ':' + current.report.revision"
          :row="current"
          :people="data.people"
          :may-review="mayReview"
          @inspect="inspecting = true"
        />
        <ReportDrawer
          v-if="inspecting"
          v-model="inspecting"
          :key="current.id + ':' + current.report.revision"
          :row="current"
          :data="data"
          :may-review="mayReview"
        />
      </div>
      <EmptyState v-else title="گزارشی برای این فیلترها یافت نشد." />
    </template>
    <template v-else>
      <VarianceTable :rows="variances" :may-resolve="mayResolve" @inspect="decision = $event" />
      <VarianceDecisionModal
        v-if="decision"
        :model-value="true"
        :row="decision"
        :may-resolve="mayResolve"
        :people="data.people"
        @update:model-value="decision = undefined"
      />
    </template>
  </div>
</template>
