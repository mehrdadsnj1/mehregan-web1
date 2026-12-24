import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computeStatementMetrics, type StatementStage } from '../engines/billing'
import type { AsBuiltInput, DeductionInput, FinalizeItemInput, StatementRow } from '../services/statements'
import {
  finalizeStatements,
  openStatements,
  recordAsBuilt,
  upsertStatementDeduction,
  exportStatementsExcel,
} from '../services/adapters'
import { useAuth } from '../stores/auth'
import { useProject } from '../stores/project'
import { searchKey } from '../utils/persian'
import { useAction } from './useAction'

export type StageFilter = 'all' | StatementStage
export interface LineDecisionDraft {
  source: 'virtual' | 'actual' | 'manual'
  manualValue: number
}

export function useStatements() {
  const auth = useAuth()
  const project = useProject()
  const cache = useQueryClient()
  const action = useAction()

  const actor = computed(() => auth.actor)
  const query = useQuery({
    queryKey: computed(() => ['mehregan', 'statements', actor.value]),
    queryFn: () => openStatements(actor.value),
    enabled: computed(() => Boolean(project.selected && auth.authenticated)),
  })

  const contractorId = ref('')
  const floorId = ref('')
  const specialty = ref('')
  const stageFilter = ref<StageFilter>('all')
  const search = ref('')
  const showRial = ref(true)
  const decisions = reactive<Record<string, LineDecisionDraft>>({})

  function decisionFor(row: StatementRow): LineDecisionDraft {
    const id = row.statement.id
    if (!decisions[id]) {
      decisions[id] = {
        source: row.statement.status === 'finalApproved' ? row.statement.final.source : 'actual',
        manualValue:
          row.statement.status === 'finalApproved' && row.statement.final.source === 'manual'
            ? row.statement.final.adjustment.volume.value
            : row.statement.status !== 'virtual'
              ? row.statement.actual.volume.value
              : row.statement.virtual.volume.value,
      }
    }
    return decisions[id]!
  }

  const filteredRows = computed(() => {
    const data = query.data.value
    if (!data) return []
    const q = searchKey(search.value)
    return data.rows.filter((row) => {
      if (contractorId.value && row.statement.contractorId !== contractorId.value) return false
      if (floorId.value && row.floorId !== floorId.value) return false
      if (specialty.value && row.specialty !== specialty.value) return false
      if (stageFilter.value !== 'all' && row.stage !== stageFilter.value) return false
      if (q) {
        const hay = searchKey(
          `${row.wbsCode} ${row.activityName} ${row.placeLabel} ${row.contractorName} ${row.specialty}`,
        )
        if (!hay.includes(q)) return false
      }
      return true
    })
  })

  const filteredDeductions = computed(() => {
    const data = query.data.value
    if (!data) return []
    const q = searchKey(search.value)
    return data.deductions.filter((d) => {
      if (contractorId.value && d.contractorId !== contractorId.value) return false
      if (q) {
        const hay = searchKey(`${d.contractorName} ${d.activityName} ${d.materialName} ${d.placeLabel}`)
        if (!hay.includes(q)) return false
      }
      return true
    })
  })

  const filteredMetrics = computed(() => {
    const confirmed = filteredDeductions.value
      .filter((d) => d.deduction)
      .map((d) => ({ id: d.deduction!.id, amountRial: d.deduction!.amountRial }))
    return computeStatementMetrics(
      filteredRows.value.map((r) => r.statement),
      confirmed,
    )
  })

  const batchCandidates = computed(() => {
    const ready = filteredRows.value.filter((r) => r.statement.status === 'actual')
    if (!ready.length) return []
    const contractors = new Set(ready.map((r) => r.statement.contractorId))
    return contractors.size === 1 ? ready : []
  })

  async function invalidate() {
    for (const key of ['statements', 'variance', 'reviews']) {
      await cache.invalidateQueries({ queryKey: ['mehregan', key] })
    }
  }

  async function saveAsBuilt(input: AsBuiltInput) {
    return action.run(async () => {
      const updated = await recordAsBuilt(actor.value, input)
      await invalidate()
      return updated
    }, 'برداشت واقعی (As-Built) با موفقیت ثبت شد.')
  }

  async function saveDeduction(input: DeductionInput) {
    return action.run(async () => {
      const saved = await upsertStatementDeduction(actor.value, input, query.data.value?.revision)
      await invalidate()
      return saved
    }, 'مبلغ کسر مغایرت مصالح با موفقیت ثبت شد.')
  }

  async function finalize(rowsToLock: StatementRow[], remarks?: string, revision?: number) {
    const items: FinalizeItemInput[] = rowsToLock.map((row) => {
      const draft = decisionFor(row)
      return {
        statementId: row.statement.id,
        revision: row.statement.revision ?? 0,
        decision:
          draft.source === 'manual'
            ? { source: 'manual', value: draft.manualValue }
            : { source: draft.source },
      }
    })
    return action.run(async () => {
      const result = await finalizeStatements(
        actor.value,
        {
          items,
          ...(remarks ? { remarks } : {}),
        },
        revision,
      )
      await invalidate()
      return result
    }, 'صورت‌وضعیت با موفقیت تأیید نهایی و قفل شد.')
  }

  async function exportExcel() {
    const data = query.data.value
    if (!data) return
    const scope = contractorId.value
      ? (data.contractors.find((c) => c.id === contractorId.value)?.name ?? contractorId.value)
      : 'همه پیمانکاران'
    await action.run(
      () => exportStatementsExcel(data, filteredRows.value, filteredDeductions.value, scope),
      'فایل اکسل صورت‌وضعیت تولید و دانلود شد.',
    )
  }

  return {
    data: query.data,
    isLoading: query.isLoading,
    pending: action.pending,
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
  }
}
