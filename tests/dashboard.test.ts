import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { createMehreganApp } from '../src/app'
import { useDashboard } from '../src/composables/useDashboard'
import { weightedProgress } from '../src/engines/dashboardMetrics'
import { calculateCPM } from '../src/engines/scheduler'
import { computeStatementMetrics } from '../src/engines/billing'
import { byDay } from '../src/engines/dailyReportRules'
import { inspect, resetDemoData, transaction } from '../src/services/mockDb'
import { useAuth } from '../src/stores/auth'
import { submitReport } from '../src/services/dailyReports'
import { openDashboard } from '../src/services/dashboard'
import { date, projectId } from '../src/services/planning'
import { openSetup, publishProject } from '../src/services/projects'
import { openGantt, operationalSchedule, publishSchedule, saveGantt } from '../src/services/schedule'
import { checkIn, checkOut, openWarehouse } from '../src/services/warehouse'
import { openProcurement, referPurchase } from '../src/services/procurement'
import { openApprovals, resolveVariance, reviewReport } from '../src/services/approvals'
import { finalizeStatements, openStatements, upsertStatementDeduction } from '../src/services/statements'
import { updatePresence } from '../src/services/profile'
import { useProject } from '../src/stores/project'
import type { Actor, RoleKey } from '../src/types/rbac'

const actor = (role: RoleKey): Actor => ({ projectId, userId: role, role })
const pm = actor('projectManager')
const control = actor('projectControlManager')
const keeper = actor('warehouseKeeper')

beforeEach(resetDemoData)

async function observe() {
  const { app, pinia, router, cache } = createMehreganApp(createMemoryHistory())
  await router.push('/dashboard')
  const scope = effectScope()
  const dashboard = app.runWithContext(() => scope.run(useDashboard)!)
  const current = () => dashboard.data.value!
  await vi.waitFor(() => expect(current()).toBeDefined())
  return {
    ...dashboard,
    current,
    project: useProject(pinia),
    cache,
    stop() {
      scope.stop()
      cache.clear()
    },
  }
}

async function newProject() {
  const { draft, version } = openSetup(pm, true)
  draft.name = 'آزمایش داشبورد'
  draft.code = 'D39'
  draft.startDate = date(7)
  const type = draft.unitTypes[0]!
  draft.boq.push({
    unitTypeId: type.id,
    spaceId: type.spaces[1]!.id,
    wbsItemId: 'wall',
    quantity: { value: 50, unit: 'مترمربع' },
  })
  return publishProject(pm, draft, true, version)
}

describe('Executive dashboard', () => {
  it('weights each task by duration, clamps before averaging and ignores milestones', () => {
    const row = operationalSchedule()[0]!
    const entry = (durationDays: number, start: number, progressPercent: number) => ({
      task: { ...row.task, progressPercent },
      timing: { ...row.timing, startDate: date(start), durationDays },
    })
    const milestone = entry(0, -2, 100)
    const tasks = [entry(2, -20, 100), entry(6, -2, 25), entry(2, 20, 0), milestone]
    expect(weightedProgress(tasks, date(0))).toEqual({ planned: 50, actual: 35 })
    expect(weightedProgress(tasks, date(-30))?.planned).toBe(0)
    expect(weightedProgress(tasks, date(30))?.planned).toBe(100)
    expect(weightedProgress([milestone], date(0))).toBeNull()
    expect(weightedProgress([], date(0))).toBeNull()
  })

  it('matches operational CPM, floor progress, warehouse, procurement, reviews and signed billing', () => {
    const data = openDashboard(pm)
    const db = inspect()
    const { plan } = openGantt(pm)
    const cpm = calculateCPM(plan)
    const issued = operationalSchedule()
    const schedule = data.schedule!
    expect(schedule).toMatchObject({
      count: cpm.tasks.length,
      duration: cpm.durationDays,
      finish: plan.finish,
      critical: cpm.tasks.filter((t) => t.isCritical).length,
      version: null,
    })
    const weight = issued.reduce((s, r) => s + r.timing.durationDays, 0)
    const actual = issued.reduce((s, r) => s + r.task.progressPercent * r.timing.durationDays, 0)
    expect(schedule.progress!.actual).toBeCloseTo(actual / weight)
    for (const f of schedule.floors) {
      const tasks = issued.filter((r) => r.task.location.floorId === f.id)
      expect(f.progress).toEqual(weightedProgress(tasks, db.today))
    }
    const first = schedule.urgent[0]!
    expect(cpm.tasks.find((t) => t.taskId === first.id)).toMatchObject({
      isCritical: true,
      totalFloat: first.float,
    })
    expect(schedule.milestones[0]?.finish).toBe(
      plan.schedule
        .filter((_, i) => plan.tasks[i]!.location.floorId === schedule.milestones[0]!.id)
        .map((t) => t.finishDate)
        .sort((a, b) => byDay(b) - byDay(a))[0],
    )
    const wh = openWarehouse(pm)
    const purchases = openProcurement(pm).requests.filter((p) => p.stage.value === 'requested')
    const approvals = openApprovals(pm)
    const variances = approvals.variances.filter((v) => v.requiresPmDecision)
    const pending = approvals.reports.filter((r) => ['submitted', 'fieldApproved'].includes(r.review.status))
    const stock = wh.stock.length + wh.shortages.length
    expect(data.risks).toEqual({
      stock,
      purchases: purchases.length,
      variances: variances.length,
      total: stock + purchases.length + variances.length,
    })
    expect(data.financial).toMatchObject(computeStatementMetrics(db.statements, db.statementDeductions))
    const ready = db.statements.filter((s) => s.status === 'actual')
    expect(data.actions).toHaveLength(data.risks!.total + pending.length + ready.length)
    expect(
      data
        .actions!.filter((a) => a.kind === 'report')
        .map((a) => a.to.query.report)
        .sort(),
    ).toEqual(pending.map((r) => r.id).sort())
    expect(data.actions!.find((a) => a.kind === 'purchase')?.to.query.request).toBe(purchases[0]!.id)
    const times = data.events!.map((e) => e.time)
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('retains the issued schedule until reissue, including live progress and warehouse locks', async () => {
    const { current, stop } = await observe()
    try {
      const baseline = publishSchedule(control, openGantt(control).version)
      const task = current().schedule!.urgent.find((t) => t.blocked)!
      saveGantt(control, openGantt(control).version, {
        kind: 'update',
        id: task.id,
        input: { crews: task.crews, durationOverride: 50 },
      })
      await vi.waitFor(() =>
        expect(current().schedule).toMatchObject({
          dirty: true,
          version: baseline.version,
          duration: baseline.durationDays,
        }),
      )
      expect(openGantt(control).plan.durationDays).toBeGreaterThan(baseline.durationDays)
      const active = baseline.activities.find((t) => t.id === task.id)!
      const locked = current().schedule!.locked!
      for (const material of active.requiredMaterials) {
        checkOut(keeper, {
          ...active.location,
          taskId: active.id,
          itemId: material.itemId,
          quantity: material.quantity.value,
          recipient: 'مجری',
        })
      }
      await vi.waitFor(() => expect(current().schedule!.locked).toBe(locked - 1))
      expect(current().schedule!.urgent.find((t) => t.id === task.id)?.blocked).toBe(false)
      const next = publishSchedule(control, openGantt(control).version)
      await vi.waitFor(() =>
        expect(current().schedule).toMatchObject({
          dirty: false,
          version: next.version,
          duration: next.durationDays,
        }),
      )
    } finally {
      stop()
    }
  })

  it('tracks daily submission and both pending stages without applying partial progress until final approval', async () => {
    const { current, stop } = await observe()
    try {
      const initial = current().schedule!
      const draft = inspect().reports.find((r) => r.review.status === 'draft')!
      const action = () => current().actions!.find((a) => a.to.query.report === draft.id)
      expect(action()).toBeUndefined()
      const submitted = submitReport(actor('siteSupervisor'), draft)
      await vi.waitFor(() => expect(action()?.detail).toContain('مدیر اجرایی'))
      const checked = await reviewReport(actor('executiveManager'), {
        reportId: submitted.id,
        revision: submitted.revision!,
        action: 'approve',
      })
      await vi.waitFor(() => expect(action()?.detail).toContain('کنترل پروژه'))
      expect(current().schedule!.progress).toEqual(initial.progress)
      await reviewReport(control, { reportId: checked.id, revision: checked.revision!, action: 'approve' })
      await vi.waitFor(() => expect(action()).toBeUndefined())
      expect(current().schedule!.inProgress).toBe(initial.inProgress + 1)
      expect(current().schedule!.progress!.actual).toBeGreaterThan(initial.progress!.actual)
    } finally {
      stop()
    }
  })

  it('refreshes an active Vue Query observer through the entire approval, variance, purchase and billing workflow', async () => {
    publishSchedule(control, openGantt(control).version)
    const { current, stop } = await observe()
    try {
      const original = current()
      const progress = original.schedule!.progress!
      const variance = openApprovals(pm).variances.find((v) => v.requiresPmDecision)!
      await reviewReport(control, { reportId: 'report-1', revision: 0, action: 'approve' })
      await vi.waitFor(() => expect(current().schedule!.progress!.actual).toBeGreaterThan(progress.actual))
      expect(current().schedule!.progress!.planned).toBe(progress.planned)
      expect(current().financial!.total).toBe(original.financial!.total + 1)
      expect(current().financial).toMatchObject(openStatements(pm).metrics)
      expect(current().actions!.some((a) => a.to.query.report === 'report-1')).toBe(false)
      expect(current().events![0]!.kind).toBe('report')
      const before = current().risks!.total
      const decision = await resolveVariance(pm, {
        id: variance.id,
        version: variance.version,
        decision: 'deductFromStatement',
        explanation: 'ثبت کسر مصالح',
      })
      await vi.waitFor(() => expect(current().risks!.total).toBe(before - 1))
      expect(current().financial!.unpricedDeductions).toBe(1)
      await upsertStatementDeduction(pm, { varianceDecisionId: decision.id, amountRial: 200_000_000 })
      await vi.waitFor(() => expect(current().financial!.netPayableRial).toBeLessThan(0))
      referPurchase(pm, 'p1', 'procurement')
      await vi.waitFor(() => expect(current().risks!.total).toBe(before - 2))
      expect(current().actions!.some((a) => a.kind === 'purchase')).toBe(false)
      const ready = openStatements(pm).rows.find((r) => r.statement.status === 'actual')!.statement
      await finalizeStatements(pm, {
        items: [
          {
            statementId: ready.id,
            revision: ready.revision ?? 0,
            decision: { source: 'virtual' },
          },
        ],
      })
      await vi.waitFor(() => expect(current().financial!.finalizedCount).toBe(1))
      expect(current().financial).toMatchObject(openStatements(pm).metrics)
      expect(current().financial!.deductionTotalRial).toBe(200_000_000)
      expect(current().actions!.some((a) => a.kind === 'statement')).toBe(false)
      expect(current().events!.map((e) => e.kind)).toEqual(
        expect.arrayContaining(['report', 'purchase', 'statement', 'movement']),
      )
      checkIn(keeper, { itemId: 'glue', quantity: 100 })
      await vi.waitFor(() => expect(current().risks!.stock).toBeLessThan(original.risks!.stock!))
      expect(current()).toEqual(openDashboard(pm))
    } finally {
      stop()
    }
  })

  it('isolates wizard projects, query keys, team presence and empty schedules', async () => {
    const { current, stop, project, cache, online } = await observe()
    try {
      const original = current()
      const id = await newProject()
      project.select(id)
      await vi.waitFor(() => expect(current()?.projectId).toBe(id))
      expect(current().financial).toMatchObject({ total: 0, measuredPercent: 0, finalPercent: 0 })
      expect(current().schedule).toMatchObject({ progress: { actual: 0, planned: 0 }, version: null })
      expect(current().events).toEqual([])
      expect(current().hasReports).toBe(false)
      expect(
        current().actions!.every((a) => a.to.name === 'warehouse' && a.to.query.fromDashboard === id),
      ).toBe(true)
      expect(online.value).toHaveLength(0)
      await updatePresence({ ...pm, projectId: id }, 'online')
      await vi.waitFor(() => expect(online.value.map((p) => p.user.id)).toEqual([pm.userId]))
      transaction((db) => {
        const ids = new Set(db.tasks.filter((t) => t.projectId === id).map((t) => t.id))
        db.schedule = db.schedule.filter((t) => !ids.has(t.taskId))
        db.tasks = db.tasks.filter((t) => !ids.has(t.id))
      })
      await vi.waitFor(() => expect(current().schedule!.progress).toBeNull())
      expect(current().schedule!.floors[0]!.progress).toBeNull()
      expect(current().schedule!.duration).toBe(0)
      JSON.stringify(current(), (_, value) => {
        if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true)
        return value
      })
      project.select(projectId)
      await vi.waitFor(() => expect(current()).toEqual(original))
      expect(cache.getQueriesData({ queryKey: ['mehregan', 'dashboard'] })).toHaveLength(2)
    } finally {
      stop()
    }
  })

  it('blocks nonmembers, inactive users and roles without dashboard.read', () => {
    expect(() => openDashboard(keeper)).toThrow()
    expect(() => openDashboard({ ...pm, projectId: 'missing' })).toThrow()
    transaction((db) => {
      db.members = db.members.filter((m) => m.userId !== pm.userId)
    })
    expect(() => openDashboard(pm)).toThrow()
    transaction((db) => {
      db.members.push({ userId: pm.userId, projectId, roleIds: [pm.role] })
      db.users.find((u) => u.id === pm.userId)!.isActive = false
    })
    expect(() => openDashboard(pm)).toThrow()
  })

  it('preserves a custom landing route and limits drill-downs to granted destinations', async () => {
    const role = 'custom:observer'
    transaction((db) => {
      db.roles.push({
        id: role,
        name: 'ناظر',
        landing: 'gantt',
        permissionIds: ['dashboard.read', 'gantt.read', 'reviews.read'],
      })
      db.users.find((u) => u.id === pm.userId)!.roleIds.push(role)
      db.members.find((m) => m.userId === pm.userId)!.roleIds.push(role)
    })
    const { router, pinia } = createMehreganApp(createMemoryHistory())
    await router.push('/')
    useAuth(pinia).switchRole(role, pm.userId)
    await router.replace('/')
    expect(router.currentRoute.value.name).toBe('gantt')
    await router.push('/dashboard')
    expect(router.currentRoute.value.name).toBe('dashboard')
    const data = openDashboard({ ...pm, role })
    expect(data.schedule!.progress).toBeDefined()
    expect(data).toMatchObject({ actions: null, risks: null, events: null, financial: null })
    expect(data.schedule!.urgent.every((t) => t.blocked === null)).toBe(true)
  })

  it('masks denied data, disabled modules and compound review permissions before caching', async () => {
    const { current, error, stop } = await observe()
    try {
      transaction((db) => {
        db.disabledModules.push('statements', 'warehouse')
      })
      await vi.waitFor(() => expect(current()?.financial).toBeNull())
      expect(current().schedule!.locked).toBeNull()
      expect(current().risks).toMatchObject({ stock: null, variances: null })
      expect(current().actions!.every((a) => a.to.name === 'purchases')).toBe(true)
      expect(current().events!.every((e) => e.kind === 'purchase' || e.kind === 'report')).toBe(true)
      transaction((db) => {
        db.roles.find((r) => r.id === pm.role)!.permissionIds = ['dashboard.read']
      })
      await vi.waitFor(() => expect(current()?.schedule).toBeNull())
      expect(current()).toMatchObject({ actions: null, risks: null, events: null, financial: null })
      expect(error.value).toBeNull()
    } finally {
      stop()
    }
  })
})
