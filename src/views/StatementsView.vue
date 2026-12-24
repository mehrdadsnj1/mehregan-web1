<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDashboardTarget } from '../composables/useDashboardTarget'
import { useStatements } from '../composables/useStatements'
import type { AsBuiltInput, StatementRow } from '../services/statements'
import AsBuiltDrawer from '../components/statements/AsBuiltDrawer.vue'
import DeductionsPanel from '../components/statements/DeductionsPanel.vue'
import FinalizationBar from '../components/statements/FinalizationBar.vue'
import FinalizeModal from '../components/statements/FinalizeModal.vue'
import ReconciliationTable from '../components/statements/ReconciliationTable.vue'
import StatementKpis from '../components/statements/StatementKpis.vue'
import StatementToolbar from '../components/statements/StatementToolbar.vue'

const {
  data,
  isLoading,
  pending,
  contractorId,
  floorId,
  specialty,
  stageFilter,
  search,
  showRial,
  filteredRows,
  filteredDeductions,
  filteredMetrics,
  batchCandidates,
  decisionFor,
  saveAsBuilt,
  saveDeduction,
  finalize,
  exportExcel,
} = useStatements()

const inspectedId = ref<string | null>(null)
const drawerOpen = ref(false)
const finalizeOpen = ref(false)
const finalizeRevision = ref<number>()
const finalizeTargets = ref<StatementRow[]>([])

const inspectedRow = computed(
  () => data.value?.rows.find((r) => r.statement.id === inspectedId.value) ?? null,
)

const tabCounts = computed(() => {
  const rows = data.value?.rows ?? []
  return {
    all: rows.length,
    virtual: rows.filter((r) => r.stage === 'virtual').length,
    actual: rows.filter((r) => r.stage === 'actual').length,
    discrepancy: rows.filter((r) => r.stage === 'discrepancy').length,
    finalApproved: rows.filter((r) => r.stage === 'finalApproved').length,
  }
})

function openDrawer(row: StatementRow) {
  inspectedId.value = row.statement.id
  drawerOpen.value = true
}

useDashboardTarget(data, (workspace, query) => {
  const row = workspace.rows.find((r) => r.statement.id === query.statement)
  if (row) openDrawer(row)
})

async function handleSaveAsBuilt(input: AsBuiltInput) {
  const ok = await saveAsBuilt(input)
  if (ok) drawerOpen.value = false
}

function requestFinalize(rows: StatementRow[]) {
  if (!rows.length) return
  finalizeRevision.value = data.value?.revision
  finalizeTargets.value = rows
  finalizeOpen.value = true
}

async function handleConfirmFinalize(remarks: string) {
  const ok = await finalize(finalizeTargets.value, remarks, finalizeRevision.value)
  if (ok) {
    finalizeOpen.value = false
    finalizeTargets.value = []
  }
}
</script>
<template>
  <div v-if="isLoading" class="p-6 text-center text-sm text-muted">در حال بارگذاری صورت‌وضعیت‌ها...</div>
  <div v-else-if="data" class="grid gap-4 pb-6">
    <StatementToolbar
      v-model:contractor-id="contractorId"
      v-model:floor-id="floorId"
      v-model:specialty="specialty"
      v-model:stage-filter="stageFilter"
      v-model:search="search"
      v-model:show-rial="showRial"
      :contractors="data.contractors"
      :floors="data.floors"
      :specialties="data.specialties"
      :counts="tabCounts"
      :pending="pending"
      @export="exportExcel"
    />

    <StatementKpis :metrics="filteredMetrics" :total-rows="filteredRows.length" />

    <ReconciliationTable
      :rows="filteredRows"
      :show-rial="showRial"
      :can-edit-as-built="data.permissions.canEditAsBuilt"
      :can-finalize="data.permissions.canFinalize"
      :decision-for="decisionFor"
      @inspect="openDrawer"
      @finalize-row="(row) => requestFinalize([row])"
    />

    <DeductionsPanel
      :deductions="filteredDeductions"
      :can-edit="data.permissions.canEditDeduction"
      :pending="pending"
      @save="saveDeduction"
    />

    <FinalizationBar
      :metrics="filteredMetrics"
      :can-finalize="data.permissions.canFinalize"
      :batch-count="batchCandidates.length"
      :pending="pending"
      @finalize-batch="requestFinalize(batchCandidates)"
    />

    <AsBuiltDrawer
      v-model="drawerOpen"
      :row="inspectedRow"
      :today="data.today"
      :can-edit="data.permissions.canEditAsBuilt"
      :pending="pending"
      @save="handleSaveAsBuilt"
    />

    <FinalizeModal
      v-model="finalizeOpen"
      :rows="finalizeTargets"
      :decision-for="decisionFor"
      :pending="pending"
      @confirm="handleConfirmFinalize"
    />
  </div>
</template>
