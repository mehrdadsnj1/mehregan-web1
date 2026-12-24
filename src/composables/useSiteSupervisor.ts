import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import type { DailyReport, DailyTaskLog } from '../types/dailyReport'
import type { JalaliDate, TaskLocation } from '../types/project'
import { byDay, editable, inspectActivity, isUnplanned, samePlace } from '../engines/dailyReportRules'
import { newReport, type DailyWorkspace } from '../services/dailyReports'
import { openDailyReports, saveDraft, submitReport } from '../services/adapters'
import { useAuth } from '../stores/auth'
import { searchKey } from '../utils/persian'
import { useAction } from './useAction'

export function copyForm<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}
export function blankLog(data: DailyWorkspace, taskId: string, location: TaskLocation): DailyTaskLog {
  const row = data.tasks.find((r) => r.task.id === taskId)
  const task = row?.task
  return {
    id: '',
    taskId,
    source: task ? 'workOrder' : 'extra',
    title: task?.name ?? '',
    trade: row?.trade ?? 'عمومی',
    contractorId: task?.contractorId || 'site',
    contractorName: row?.contractor || 'نیروهای کارگاه',
    workerCount: 1,
    hoursWorked: 8,
    description: task?.name ?? '',
    location: task?.location ?? location,
    quantity: { value: 0, unit: task?.volume.unit ?? 'مترمربع' },
    status: 'inProgress',
    materialsConsumed:
      task?.requiredMaterials.map((m) => ({
        itemId: m.itemId,
        quantity: { value: 0, unit: m.quantity.unit },
      })) ?? [],
  }
}
export const emptyFilters = () => ({ floor: '', unit: '', status: '', term: '' })
export type Filters = ReturnType<typeof emptyFilters>
function activities(data: DailyWorkspace, report: DailyReport) {
  const date = byDay(report.date)
  const orders = new Set(data.orders.filter((w) => byDay(w.date) === date).flatMap((w) => w.taskIds))
  const logs = new Map(report.taskLogs.map((log) => [log.taskId, log]))
  const context = { ...data, reports: data.reports.filter((r) => r.id !== report.id) }
  const rows = data.tasks.map(({ task }) => logs.get(task.id) ?? blankLog(data, task.id, task.location))
  rows.push(...report.taskLogs.filter(isUnplanned))
  return rows
    .map((log) => {
      const row = data.tasks.find((r) => r.task.id === log.taskId)
      const place = data.places.find((p) => samePlace(p, log.location))
      const state = inspectActivity(context, log, report.date, report.review.status === 'approved')
      const recorded = logs.has(log.taskId)
      const done =
        !recorded && row && (row.task.progressPercent === 100 || state.previous >= row.task.volume.value)
      const ordered = orders.has(log.taskId)
      const due = !!row && byDay(row.start) <= date && date <= byDay(row.end)
      let priority = row && byDay(row.start) < date ? 3 : 4
      if (recorded) priority = 0
      else if (done) priority = 5
      else if (ordered) priority = 1
      else if (due) priority = 2
      return {
        log,
        state,
        recorded,
        place: place?.label ?? log.location.unitId,
        title: row?.task.name ?? log.title ?? log.description,
        done: !!done,
        ordered,
        due,
        start: row?.start,
        priority,
      }
    })
    .sort((a, b) => a.priority - b.priority)
}
export type DailyRow = ReturnType<typeof activities>[number]

export function useSiteSupervisor() {
  const auth = useAuth()
  const { data, error } = useQuery({
    queryKey: computed(() => ['mehregan', 'dailyReports', auth.actor]),
    enabled: computed(() => auth.can('dailyReports.read')),
    queryFn: () => openDailyReports(auth.actor),
    retry: false,
  })
  const chosen = ref<JalaliDate>()
  const date = computed(() => chosen.value ?? data.value?.today)
  const report = computed(() => {
    if (!date.value || !data.value) return
    const saved = data.value.reports.find(
      (r) => r.date === date.value && (auth.role !== 'siteSupervisor' || r.supervisorId === auth.userId),
    )
    return saved ?? newReport(data.value, auth.actor, date.value)
  })
  const canEdit = computed(
    () =>
      !!report.value &&
      auth.role === 'siteSupervisor' &&
      report.value.supervisorId === auth.userId &&
      editable(report.value.review) &&
      auth.can(report.value.id ? 'dailyReports.update' : 'dailyReports.create'),
  )
  const canSend = computed(() => canEdit.value && auth.can('dailyReports.create'))
  const filters = ref(emptyFilters()),
    tab = ref('tasks'),
    limit = ref(8)
  const rows = computed(() => (report.value && data.value ? activities(data.value, report.value) : []))
  const locked = computed(() => rows.value.filter((r) => r.state.check.blocked && !r.done))
  const blocked = computed(() => locked.value.find((r) => r.recorded))
  const visible = computed(() =>
    rows.value.filter((r) => {
      const f = filters.value
      if ((f.floor && r.log.location.floorId !== f.floor) || (f.unit && r.log.location.unitId !== f.unit))
        return false
      if (
        !searchKey(
          [r.title, r.place, r.log.contractorName, ...r.state.materials.map((m) => m.name)].join(' '),
        ).includes(searchKey(f.term))
      )
        return false
      switch (f.status) {
        case 'locked':
          return !r.done && r.state.check.blocked
        case 'ready':
          return !r.done && !r.state.check.blocked
        case 'daily':
          return r.due || r.ordered
        case 'entered':
          return r.recorded
        case 'extra':
          return r.log.source === 'extra'
        case 'finished':
          return r.done
        case 'planned':
          return !isUnplanned(r.log)
        default:
          return true
      }
    }),
  )
  const kpis = computed(() => ({
    planned: rows.value.filter((r) => !isUnplanned(r.log)).length,
    locked: locked.value.length,
    drafts: data.value?.reports.filter((r) => r.review.status === 'draft').length ?? 0,
    submitted:
      data.value?.reports.filter((r) => ['submitted', 'fieldApproved'].includes(r.review.status)).length ?? 0,
  }))
  const history = ref('')
  function focus(key: string) {
    if (key === 'drafts' || key === 'submitted') {
      history.value = key
      tab.value = 'history'
    } else {
      filters.value = { ...emptyFilters(), status: key }
      tab.value = 'tasks'
    }
  }
  const action = useAction()
  const editor = ref<{ kind: 'details' | 'task' | 'extra'; draft: DailyReport; log?: DailyTaskLog }>()
  function edit(kind: 'details' | 'task' | 'extra', row?: DailyRow) {
    if (!canEdit.value || !report.value || !data.value) return
    const draft = copyForm(report.value)
    action.error.value = ''
    const log = row
      ? copyForm(row.log)
      : kind === 'extra'
        ? blankLog(data.value, 'extra:' + crypto.randomUUID(), { floorId: '', unitId: '', spaceId: '' })
        : undefined
    if (log && !log.id) log.id = crypto.randomUUID()
    editor.value = { kind, draft, ...(log && { log }) }
  }
  async function save(draft: DailyReport, submit = false) {
    const saved = await action.run(
      async () => {
        const snapshot = copyForm(draft)
        return submit ? submitReport(auth.actor, snapshot) : saveDraft(auth.actor, snapshot)
      },
      submit ? 'گزارش برای مدیر اجرایی ارسال شد.' : 'پیش‌نویس ذخیره شد.',
    )
    if (saved) {
      if (editor.value?.kind === 'extra') filters.value = emptyFilters()
      editor.value = undefined
    }
  }
  function select(d: JalaliDate) {
    chosen.value = d
    action.error.value = ''
    tab.value = 'tasks'
    filters.value = emptyFilters()
    editor.value = undefined
  }
  watch(
    () => auth.actor,
    () => {
      chosen.value = undefined
      editor.value = undefined
      filters.value = emptyFilters()
      tab.value = 'tasks'
    },
  )
  watch(filters, () => (limit.value = 8), { deep: true })
  watch(
    () => filters.value.floor,
    () => (filters.value.unit = ''),
  )
  return {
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
    pending: action.pending,
    notice: action.error,
  }
}
