import type { DashboardAction, DashboardEvent, DashboardInput, DashboardTask } from '../types/dashboard'
import type { JalaliDate } from '../types/project'
import { faNumber, jalaliTime } from '../utils/persian'
import { canReview } from './approvalRules'
import { computeStatementMetrics } from './billing'
import { byDay, editable, stages } from './dailyReportRules'
import { floorLabel, projectFloors } from './ganttLayout'
import { validateCheckout } from './warehouseRules'

const day = 86_400_000
const clamp = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0)

// The operational date includes today's planned work. Zero-day milestones carry no weight.
export function weightedProgress(rows: readonly DashboardTask[], today: JalaliDate) {
  const now = byDay(today)
  let weight = 0,
    actual = 0,
    planned = 0
  for (const { task, timing } of rows) {
    const duration = timing.durationDays
    if (!Number.isFinite(duration) || duration <= 0) continue
    const elapsed = (now - byDay(timing.startDate)) / day + 1
    weight += duration
    planned += duration * clamp((100 * elapsed) / duration)
    actual += duration * clamp(task.progressPercent)
  }
  return weight ? { actual: clamp(actual / weight), planned: clamp(planned / weight) } : null
}

function scheduleSummary(input: DashboardInput, rows: DashboardTask[]) {
  const { project, today, reports, warehouse } = input
  const posted = reports?.filter((r) => !editable(r.review))
  const draftLogs = new Map(
    reports
      ?.filter((r) => editable(r.review) && byDay(r.date) === byDay(today))
      .flatMap((r) => r.taskLogs.map((log) => [log.taskId, log] as const)),
  )
  const locked = warehouse && posted ? new Set<string>() : null
  const byFloor = new Map<string, DashboardTask[]>()
  const pending: DashboardTask[] = []
  let completed = 0,
    inProgress = 0,
    critical = 0
  let finish: JalaliDate | null = null
  for (const row of rows) {
    const { task, timing } = row
    if (!finish || byDay(timing.finishDate) > byDay(finish)) finish = timing.finishDate
    const floor = task.location.floorId
    if (!byFloor.has(floor)) byFloor.set(floor, [])
    byFloor.get(floor)!.push(row)
    if (timing.isCritical) critical++
    if (task.progressPercent >= 100) {
      completed++
      continue
    }
    if (task.progressPercent > 0 || task.status === 'in_progress') inProgress++
    if (timing.isCritical) pending.push(row)
    if (locked && warehouse && posted) {
      const ledger = { task, transactions: warehouse.movements, reports: posted }
      const check = validateCheckout(
        ledger,
        draftLogs.get(task.id) ?? {
          id: '',
          taskId: task.id,
          location: task.location,
          materialsConsumed: [],
        },
        today,
      )
      if (check.blocked) locked.add(task.id)
    }
  }
  const layout = projectFloors(project)
  const floors = layout.map((floor) => {
    const tasks = byFloor.get(floor.id) ?? []
    const last = tasks.reduce<JalaliDate | null>(
      (date, { timing }) => (!date || byDay(timing.finishDate) > byDay(date) ? timing.finishDate : date),
      null,
    )
    return {
      id: floor.id,
      label: floorLabel(floor),
      count: tasks.length,
      finish: last,
      progress: weightedProgress(tasks, today),
      remaining: tasks.filter((r) => r.task.progressPercent < 100).length,
    }
  })
  const milestones = floors
    .flatMap((f) => (f.finish && f.remaining ? [{ id: f.id, label: f.label, finish: f.finish }] : []))
    .sort((a, b) => byDay(a.finish) - byDay(b.finish))
  const urgent = pending
    .sort(
      (a, b) =>
        byDay(a.timing.finishDate) - byDay(b.timing.finishDate) ||
        byDay(a.timing.startDate) - byDay(b.timing.startDate),
    )
    .map(({ task, timing }) => ({
      id: task.id,
      name: task.name,
      crews: task.crews,
      unit: layout
        .find((f) => f.id === task.location.floorId)
        ?.units.find((u) => u.id === task.location.unitId)?.label,
      floor: floors.find((f) => f.id === task.location.floorId)?.label ?? task.location.floorId,
      start: timing.startDate,
      finish: timing.finishDate,
      float: timing.totalFloat ?? null,
      blocked: locked?.has(task.id) ?? null,
    }))
  const baseline = project.baseline
  return {
    progress: weightedProgress(rows, today),
    floors,
    milestones,
    urgent,
    count: rows.length,
    completed,
    inProgress,
    critical,
    locked: locked?.size ?? null,
    finish,
    duration:
      baseline?.durationDays ??
      (finish ? Math.max(0, (byDay(finish) - byDay(project.startDate)) / day + 1) : 0),
    version: baseline?.version ?? null,
    dirty: !!baseline && baseline.revision !== (project.scheduleRevision ?? 0),
  }
}

function financialSummary({
  statements,
  deductions,
  unpricedDeductions,
}: NonNullable<DashboardInput['billing']>) {
  const total = statements.length
  const measured = statements.filter((s) => s.status !== 'virtual').length
  const metrics = computeStatementMetrics(statements, deductions)
  return {
    ...metrics,
    total,
    measured,
    unpricedDeductions,
    unpriced: statements.filter(
      (s) => s.virtual.amountRial === null || (s.status !== 'virtual' && s.actual.amountRial === null),
    ).length,
    measuredPercent: total ? (100 * measured) / total : 0,
    finalPercent: total ? (100 * metrics.finalizedCount) / total : 0,
  }
}

const priority = { urgent: 0, attention: 1, normal: 2 }

function attention(input: DashboardInput) {
  const { warehouse, reviews, purchases, billing, reports, today } = input
  const actions: DashboardAction[] = []
  const fromDashboard = input.project.id
  for (const row of warehouse?.shortages ?? []) {
    actions.push({
      kind: 'shortage',
      title: 'کسری ' + row.resource + ' · ' + faNumber(row.missing) + ' ' + row.unit,
      detail: [row.activity, row.place, 'نیاز تا ' + row.neededBy].filter(Boolean).join(' · '),
      priority: byDay(row.neededBy) - byDay(today) < 3 * day ? 'urgent' : 'attention',
      time: byDay(row.neededBy),
      to: { name: 'warehouse', query: { fromDashboard, item: row.itemId, task: row.taskId } },
    })
  }
  for (const item of warehouse?.stock ?? []) {
    const empty = item.onHand <= 0
    actions.push({
      kind: 'stock',
      title: (empty ? 'اتمام موجودی ' : 'موجودی کم ') + item.name,
      detail:
        'موجودی ' + faNumber(item.onHand) + ' ' + item.unit + ' · آستانه ' + faNumber(item.reorderThreshold),
      priority: empty ? 'urgent' : 'attention',
      time: byDay(today),
      to: { name: 'warehouse', query: { fromDashboard, item: item.id } },
    })
  }
  for (const { request, title, risk } of purchases ?? []) {
    if (request.status !== 'requested') continue
    actions.push({
      kind: 'purchase',
      title: 'ارجاع خرید ' + title,
      detail: [request.code, 'منتظر مدیر پروژه', risk].filter(Boolean).join(' · '),
      priority: risk ? 'urgent' : 'attention',
      time: request.requiredBy ? byDay(request.requiredBy) : Date.parse(request.requestedAt),
      to: { name: 'purchases', query: { fromDashboard, request: request.id } },
    })
  }
  for (const row of reviews?.variances ?? []) {
    actions.push({
      kind: 'variance',
      title: 'مغایرت ' + row.material,
      detail: [row.activity, row.place].join(' · '),
      priority: 'urgent',
      time: byDay(row.to),
      to: { name: 'reviews', query: { fromDashboard, variance: row.id } },
    })
  }
  const risks =
    warehouse || purchases || reviews
      ? {
          stock: warehouse ? warehouse.shortages.length + warehouse.stock.length : null,
          purchases: purchases ? purchases.filter((p) => p.request.status === 'requested').length : null,
          variances: reviews?.variances.length ?? null,
          total: actions.length,
        }
      : null
  if (reviews)
    for (const r of reports ?? []) {
      const status = r.review.status
      if (status !== 'submitted' && status !== 'fieldApproved') continue
      actions.push({
        kind: 'report',
        title: 'گزارش روزانه ' + r.date,
        detail: stages[status].label,
        priority: reviews.reviewer && canReview(reviews.reviewer, r) ? 'attention' : 'normal',
        time: byDay(r.date),
        to: { name: 'reviews', query: { fromDashboard, report: r.id } },
      })
    }
  if (billing)
    for (const s of billing.statements) {
      if (s.status !== 'actual') continue
      actions.push({
        kind: 'statement',
        title: 'تصویب صورت‌وضعیت ' + (billing.contractors.get(s.contractorId) ?? s.contractorId),
        detail: 'برداشت واقعی ثبت شده · منتظر تأیید نهایی',
        priority: 'attention',
        time: Date.parse(s.actual.approval.signedAt),
        to: { name: 'statements', query: { fromDashboard, statement: s.id } },
      })
    }
  actions.sort((a, b) => priority[a.priority] - priority[b.priority] || a.time - b.time)
  return { risks, actions: risks || billing ? actions : null }
}

function recentActivity(input: DashboardInput) {
  const events: DashboardEvent[] = []
  function signed(kind: DashboardEvent['kind'], id: string, title: string, iso: string) {
    events.push({ kind, id, title, time: Date.parse(iso), date: jalaliTime(iso) })
  }
  for (const r of input.reports ?? []) {
    if (r.review.status === 'approved')
      signed('report', r.id, 'تأیید نهایی گزارش ' + r.date, r.review.approvals[2].signedAt)
  }
  const receipts = new Map<string, JalaliDate>()
  // Warehouse documents have a working day but no clock time. Keep newest entries first within a day.
  for (const tx of [...(input.warehouse?.movements ?? [])].reverse()) {
    if (tx.type === 'IN' && tx.purchaseRequestId) receipts.set(tx.purchaseRequestId, tx.date)
    const title = (tx.type === 'IN' ? 'ورود ' : 'خروج ') + (input.itemNames.get(tx.itemId) ?? tx.itemId)
    events.push({
      kind: 'movement',
      id: tx.id,
      date: tx.date,
      time: byDay(tx.date),
      title: title + ' · ' + faNumber(tx.quantity.value) + ' ' + tx.quantity.unit,
    })
  }
  for (const { request: p } of input.purchases ?? []) {
    const code = p.code ?? p.id
    signed('purchase', p.id + ':request', 'ثبت درخواست خرید ' + code, p.requestedAt)
    if (p.status !== 'requested')
      signed('purchase', p.id + ':refer', 'ارجاع خرید ' + code, p.approval.signedAt)
    if (p.status === 'sent' || p.status === 'received')
      signed('purchase', p.id + ':send', 'ارسال سفارش ' + code, p.sentAt)
    const date = receipts.get(p.id)
    if (date && p.status === 'received')
      events.push({
        kind: 'purchase',
        id: p.id + ':receipt',
        date,
        time: byDay(date),
        title: 'تحویل سفارش ' + code,
      })
  }
  if (input.billing)
    for (const s of input.billing.statements) {
      if (s.status === 'finalApproved')
        signed(
          'statement',
          s.id,
          'تصویب صورت‌وضعیت ' + (input.billing.contractors.get(s.contractorId) ?? s.contractorId),
          s.final.approval.signedAt,
        )
    }
  return events.sort((a, b) => b.time - a.time).slice(0, 6)
}

export function dashboardMetrics(input: DashboardInput) {
  return {
    projectId: input.project.id,
    name: input.project.name,
    today: input.today,
    schedule: input.schedule ? scheduleSummary(input, input.schedule) : null,
    financial: input.billing ? financialSummary(input.billing) : null,
    ...attention(input),
    events:
      input.reports || input.warehouse || input.purchases || input.billing ? recentActivity(input) : null,
    hasReports: input.reports ? input.reports.some((r) => !editable(r.review)) : null,
  }
}
export type DashboardMetrics = ReturnType<typeof dashboardMetrics>
