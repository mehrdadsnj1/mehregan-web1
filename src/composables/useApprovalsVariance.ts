import { useDashboardTarget } from './useDashboardTarget'
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAuth } from '../stores/auth'
import { canReview } from '../engines/approvalRules'
import { byDay, isUnplanned, samePlace, stages } from '../engines/dailyReportRules'
import type { ReviewWorkspace, VarianceRow } from '../services/approvals'
import { openApprovals } from '../services/adapters'
import type { DailyReport } from '../types/dailyReport'
import { searchKey, fa } from '../utils/persian'

export const varianceStates = {
  in_progress: { label: 'در حال اجرا', tone: 'neutral' },
  matched: { label: 'بدون اختلاف', tone: 'success' },
  allowable_waste: { label: 'پرت مجاز', tone: 'gold' },
  discrepancy: { label: 'نیازمند تصمیم مدیر پروژه', tone: 'danger' },
  resolved: { label: 'تعیین تکلیف شده', tone: 'success' },
} as const

export function varianceStatus(row: VarianceRow) {
  return row.resolution ? 'resolved' : row.classification
}
export function activityRows(data: ReviewWorkspace, r: DailyReport) {
  return r.taskLogs.map((log) => {
    const task = data.tasks.find((t) => t.task.id === log.taskId)?.task
    const location = data.places.find((p) => samePlace(p, log.location))
    return {
      ...log,
      title: fa(task?.name || log.title || log.description),
      place: location?.label ?? fa(log.location.unitId),
      unplanned: isUnplanned(log),
      billable: log.status === 'completed' && log.contractorId !== 'site',
    }
  })
}
function summary(data: ReviewWorkspace, report: DailyReport) {
  const author = data.people.find((u) => u.value === report.supervisorId)?.label ?? 'سرپرست کارگاه'
  const logs = activityRows(data, report)
  return {
    id: report.id,
    report,
    author,
    stage: stages[report.review.status],
    logs,
    extra: logs.filter((l) => l.source === 'extra').length,
    finished: logs.filter((l) => l.status === 'completed').length,
    workers: logs.reduce((sum, l) => sum + l.workerCount, 0),
    search: searchKey(
      [
        author,
        report.date,
        report.dayOfWeek,
        ...logs.flatMap((l) => [l.title, l.place, l.contractorName, l.description]),
      ].join(' '),
    ),
  }
}
export type ReportRow = ReturnType<typeof summary>
const filters = () => ({ floor: '', status: '', term: '', period: 'all' })
export type ReviewFilters = ReturnType<typeof filters>

export function useApprovalsVariance() {
  const auth = useAuth()
  const { data, error } = useQuery({
    queryKey: computed(() => ['mehregan', 'reviews', auth.actor]),
    enabled: computed(() => auth.can('reviews.read')),
    queryFn: () => openApprovals(auth.actor),
    retry: false,
  })
  const tab = ref('reports'),
    filter = ref(filters()),
    selected = ref(''),
    inspecting = ref(false)
  const decision = ref<VarianceRow>()
  const floors = computed(() => [
    ...new Map(data.value?.places.map((p) => [p.floorId, { value: p.floorId, label: p.floor }])).values(),
  ])
  const kpis = computed(() => {
    const reports = data.value?.reports ?? []
    return {
      submitted: reports.filter((r) => r.review.status === 'submitted').length,
      fieldApproved: reports.filter((r) => r.review.status === 'fieldApproved').length,
      approved: reports.filter((r) => r.review.status === 'approved').length,
      discrepancy: data.value?.variances.filter((v) => v.requiresPmDecision).length ?? 0,
    }
  })
  const queue = computed(() => data.value?.reports.map((r) => summary(data.value!, r)) ?? [])
  const reports = computed(() => {
    const f = filter.value
    return queue.value.filter(
      (row) =>
        (!f.floor || row.logs.some((l) => l.location.floorId === f.floor)) &&
        (!f.status || row.report.review.status === f.status) &&
        row.search.includes(searchKey(f.term)),
    )
  })
  const current = computed(
    () =>
      reports.value.find((r) => r.id === selected.value) ??
      reports.value.find((r) => canReview(auth.actor, r.report)) ??
      reports.value[0],
  )
  const variances = computed(() => {
    const f = filter.value
    const days = f.period === 'weekly' ? 7 : f.period === 'monthly' ? 30 : Infinity
    const today = data.value && byDay(data.value.today)
    return (data.value?.variances ?? [])
      .filter(
        (v) =>
          (!f.floor || f.floor === v.floorId) &&
          (!f.status || varianceStatus(v) === f.status) &&
          (today === undefined || today - byDay(v.to) < days * 86400000) &&
          searchKey([v.material, v.place, v.activity, v.contractor].join(' ')).includes(searchKey(f.term)),
      )
      .sort((a, b) => Number(b.requiresPmDecision) - Number(a.requiresPmDecision))
  })
  const mayResolve = computed(() => auth.role === 'projectManager' && auth.can('reviews.approve'))
  const mayReview = computed(
    () => !!current.value && auth.can('dailyReports.approve') && canReview(auth.actor, current.value.report),
  )
  function focus(status: string) {
    tab.value = status === 'discrepancy' ? 'variance' : 'reports'
    filter.value = { ...filters(), status: filter.value.status === status ? '' : status }
  }
  function select(id: string) {
    selected.value = id
    if (window.matchMedia('(max-width: 1023px)').matches) inspecting.value = true
  }
  watch(
    tab,
    () => {
      filter.value.status = ''
      inspecting.value = false
      decision.value = undefined
    },
    { flush: 'sync' },
  )
  watch(
    () => auth.actor,
    () => {
      filter.value = filters()
      tab.value = 'reports'
      selected.value = ''
      inspecting.value = false
      decision.value = undefined
    },
  )
  watch(
    () => current.value?.id,
    (id) => {
      if (!id) inspecting.value = false
    },
  )
  useDashboardTarget(data, (workspace, query) => {
    const row = workspace.variances.find((v) => v.id === query.variance)
    if (row) {
      tab.value = 'variance'
      decision.value = row
    } else {
      const report = workspace.reports.find((r) => r.id === query.report)
      if (report) select(report.id)
    }
  })
  return {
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
  }
}
