import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/vue-query'
import { createMemoryHistory } from 'vue-router'
import { createMehreganApp } from '../src/app'
import { useAuth } from '../src/stores/auth'
import { connectCache } from '../src/services'
import { inspect, resetDemoData, save, transaction } from '../src/services/mockDb'
import { openApprovals, reviewReport, resolveVariance } from '../src/services/approvals'
import { newReport, openDailyReports, saveDraft, submitReport } from '../src/services/dailyReports'
import { openGantt, operationalSchedule, publishSchedule } from '../src/services/schedule'
import { createSnapshot, exportSnapshot, importSnapshot, restoreSnapshot } from '../src/services/backup'
import { date, projectId } from '../src/services/planning'
import { allSlices } from '../src/types/backup'
import type { Actor, RoleKey } from '../src/types/rbac'
import type { DailyReport } from '../src/types/dailyReport'

const actor = (role: RoleKey): Actor => ({ role, userId: role, projectId })
const supervisor = actor('siteSupervisor'),
  exec = actor('executiveManager'),
  control = actor('projectControlManager')
const pm = actor('projectManager'),
  admin = actor('systemAdmin')
const report = (i: number) => inspect().reports[i]!
const review = (user: Actor, r: DailyReport, remark?: string) =>
  reviewReport(user, {
    reportId: r.id,
    revision: r.revision ?? 0,
    action: remark === undefined ? 'approve' : 'return',
    ...(remark !== undefined && { remark }),
  })
const variances = () => openApprovals(pm).variances
function deduction() {
  const { id, version } = variances().find((v) => v.requiresPmDecision)!
  return {
    id,
    version,
    decision: 'deductFromStatement' as const,
    explanation: 'کسری بلوک‌ها در صورت‌وضعیت بررسی شود.',
  }
}
beforeEach(resetDemoData)
afterEach(() => vi.unstubAllGlobals())

describe('Ordered report reviews', () => {
  it.each([
    [exec, 2],
    [control, 1],
  ] as const)(
    'returns to the owner, retains immutable history, and restarts signatures (%o)',
    async (user, i) => {
      const original = report(i)
      for (const reason of ['', '   ', '1234', 'fix this'])
        await expect(review(user, original, reason)).rejects.toThrow(/فارسی/)
      const returned = await review(user, original, 'مقدار اجرا را بررسی کنید')
      expect(returned.review).toMatchObject({ status: 'returned', approvals: [] })
      expect(returned.returns?.[0]).toMatchObject({
        returnedBy: { userId: user.userId },
        approvals: original.review.approvals,
      })
      returned.returns = []
      returned.taskLogs[0]!.description = 'شرح اصلاح شده'
      const draft = saveDraft(supervisor, returned)
      const resent = submitReport(supervisor, draft)
      expect(resent.review).toMatchObject({ status: 'submitted', approvals: [{ role: 'siteSupervisor' }] })
      expect(resent.returns?.[0]?.remarks).toContain('مقدار')
      await expect(review(exec, original)).rejects.toThrow()
      const before = inspect()
      const field = await review(exec, resent)
      expect(field.review).toMatchObject({
        status: 'fieldApproved',
        approvals: [{ userId: supervisor.userId }, { userId: exec.userId }],
      })
      expect(inspect().tasks).toEqual(before.tasks)
      expect(inspect().statements).toEqual(before.statements)
      expect(() => saveDraft(supervisor, draft)).toThrow()
    },
  )

  it('updates live Gantt, preserves the issued baseline and issues only one priced line across racing retries', async () => {
    const cache = new QueryClient(),
      stop = connectCache(cache)
    const spy = vi.spyOn(cache, 'invalidateQueries')
    try {
      const baseline = publishSchedule(control, openGantt(control).version)
      const r = await review(exec, report(2))
      const id = r.taskLogs[0]!.taskId
      spy.mockClear()
      const results = await Promise.allSettled([review(control, r), review(control, r)])
      expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
      const after = inspect()
      await expect(review(control, report(2))).rejects.toThrow()
      expect(inspect()).toEqual(after)
      expect(after.projects[0]!.baseline).toEqual(baseline)
      expect(openGantt(control).plan.tasks.find((t) => t.id === id)).toMatchObject({
        progressPercent: 100,
        status: 'completed',
        approvedQuantity: 20,
      })
      expect(operationalSchedule().find((t) => t.task.id === id)?.task.status).toBe('completed')
      expect(after.statements.filter((s) => s.taskId === id)).toMatchObject([
        {
          status: 'virtual',
          contractorId: 'company-wall',
          unitPriceRial: 2400000,
          virtual: {
            amountRial: 48000000,
            reportId: r.id,
            taskLogId: r.taskLogs[0]!.id,
            approvals: [
              { userId: supervisor.userId },
              { userId: exec.userId },
              { userId: control.userId, signatureUrl: expect.any(String), signedAt: expect.any(String) },
            ],
          },
        },
      ])
      for (const key of [
        'dailyReports',
        'gantt',
        'operationalSchedule',
        'reviews',
        'variance',
        'warehouse',
        'statements',
      ])
        expect(spy).toHaveBeenCalledWith({ queryKey: ['mehregan', key] })
    } finally {
      stop()
      cache.clear()
    }
  })

  it('bills total signed volume across days without changing daily quantities or counting partial work twice', async () => {
    const first = await review(exec, submitReport(supervisor, report(3)))
    const prior = await createSnapshot(admin, ['reports'])
    const approved = await review(control, first)
    const log = approved.taskLogs[0]!
    const live = () => inspect().tasks.find((t) => t.id === log.taskId)!
    expect(live()).toMatchObject({ status: 'in_progress', progressPercent: 48, approvedQuantity: 12 })
    expect(inspect().statements).toHaveLength(1)
    await restoreSnapshot(admin, prior, ['reports'])
    await expect(review(control, first)).rejects.toThrow()
    expect(live().progressPercent).toBe(48)
    transaction((db) => {
      db.reports[3] = approved
    })
    const second = newReport(openDailyReports(supervisor), supervisor, date(1))
    second.taskLogs = [
      { ...log, id: 'finish', status: 'completed', quantity: { ...log.quantity, value: 13 } },
    ]
    const signed = await review(control, await review(exec, submitReport(supervisor, second)))
    expect(signed.taskLogs[0]?.quantity.value).toBe(13)
    expect(live().progressPercent).toBe(100)
    expect(inspect().statements.at(-1)?.virtual).toMatchObject({
      volume: { value: 25 },
      amountRial: 60000000,
    })
  })

  it('never applies unscheduled work to Gantt and supports unpriced completed contractor work', async () => {
    const extra = newReport(openDailyReports(supervisor), supervisor, date(1))
    extra.taskLogs = [
      {
        ...report(3).taskLogs[0]!,
        id: 'unplanned',
        taskId: 'extra:repair',
        title: 'بازسازی',
        source: 'extra',
        justification: 'دستور کار',
        status: 'completed',
        materialsConsumed: [],
      },
    ]
    const before = inspect()
    await review(control, await review(exec, submitReport(supervisor, extra)))
    expect(inspect().tasks).toEqual(before.tasks)
    expect(inspect().statements.at(-1)).toMatchObject({
      taskId: 'extra:repair',
      virtual: { amountRial: null },
    })
  })

  it('rolls back the signature, progress and lines on billing failure or invalid checkout', async () => {
    transaction((db) => {
      db.rates.push(db.rates.find((r) => r.taskId === report(1).taskLogs[0]!.taskId)!)
    })
    const before = inspect()
    await expect(review(control, report(1))).rejects.toThrow(/Ambiguous/)
    expect(inspect()).toEqual(before)
    transaction((db) => {
      db.transactions = db.transactions.filter((t) => t.id !== 'out-1B')
    })
    const invalid = inspect()
    await expect(review(control, report(1))).rejects.toThrow(/انبار/)
    expect(inspect()).toEqual(invalid)
  })
})

describe('Review roles and variance decisions', () => {
  it('switches real seeded identities even when a prior signer also has both roles', async () => {
    transaction((db) => {
      for (const list of [
        db.users.find((u) => u.id === supervisor.userId)!,
        db.members.find((m) => m.userId === supervisor.userId)!,
      ])
        list.roleIds.push('executiveManager', 'projectControlManager')
    })
    const { router, pinia } = createMehreganApp(createMemoryHistory())
    await router.push('/')
    const auth = useAuth(pinia)
    for (const user of [supervisor, exec, control, pm]) {
      auth.switchRole(user.role)
      expect(auth.actor).toEqual(user)
    }
    await expect(review({ ...exec, userId: supervisor.userId }, report(2))).rejects.toThrow()
    await expect(review({ ...control, userId: supervisor.userId }, report(1))).rejects.toThrow()
  })

  it('does not equate any grant with a workflow role, accepts only the current stage and checks membership', async () => {
    transaction((db) => {
      for (const role of db.roles)
        role.permissionIds.push(
          'reviews.read',
          'reviews.approve',
          'dailyReports.read',
          'dailyReports.approve',
          'warehouse.read',
        )
    })
    for (const user of [pm, admin, control]) await expect(review(user, report(2))).rejects.toThrow()
    for (const user of [pm, admin, exec]) await expect(review(user, report(1))).rejects.toThrow()
    for (const user of [exec, control, admin])
      await expect(resolveVariance(user, deduction())).rejects.toThrow()
    await expect(review({ ...exec, userId: 'unknown' }, report(2))).rejects.toThrow()
    expect(() => openApprovals({ ...pm, projectId: 'other' })).toThrow()
    const request = deduction()
    transaction((db) => {
      db.roles.find((r) => r.id === pm.role)!.permissionIds = [
        'reviews.read',
        'warehouse.read',
        'dailyReports.read',
      ]
      db.disabledModules.push('dailyReports')
    })
    await expect(review(exec, report(2))).rejects.toThrow()
    await expect(resolveVariance(pm, request)).rejects.toThrow()
    await expect(save('varianceDecisions' as never, [] as never)).rejects.toThrow()
    await expect(save('statements' as never, [] as never)).rejects.toThrow()
  })

  it('classifies open balances, an exact match, 5% waste and decisions above the threshold', async () => {
    const row = (unit: string) => variances().find((v) => v.unitId === unit)!
    expect(row('2A')).toMatchObject({
      classification: 'in_progress',
      issued: 300,
      reported: 0,
      requiresPmDecision: false,
    })
    expect(row('1A')).toMatchObject({ classification: 'discrepancy', variance: 50, requiresPmDecision: true })
    expect(row('1B').classification).toBe('in_progress')
    await review(control, report(1))
    expect(row('1B').classification).toBe('matched')
    transaction((db) => {
      db.reports[2]!.taskLogs[0]!.materialsConsumed[0]!.quantity.value = 228
    })
    await review(control, await review(exec, report(2)))
    expect(row('1common')).toMatchObject({
      classification: 'allowable_waste',
      variancePercent: 5,
      requiresPmDecision: false,
    })
    for (const unit of ['2A', '1B', '1common'])
      await expect(
        resolveVariance(pm, { ...deduction(), id: row(unit).id, version: row(unit).version }),
      ).rejects.toThrow()
  })

  it('locks decisions to the audited balance and exposes the contractor reference without posting a stock or financial movement', async () => {
    const request = deduction(),
      before = inspect()
    await expect(resolveVariance(pm, { ...request, explanation: ' ' })).rejects.toThrow()
    const record = await resolveVariance(pm, request)
    expect(record).toMatchObject({
      contractorId: 'company-wall',
      taskId: report(0).taskLogs[0]!.taskId,
      unitId: '1A',
      floorId: 'f1',
      itemId: 'block',
      decision: 'deductFromStatement',
      issued: 300,
      reported: 250,
      approval: { userId: pm.userId },
    })
    expect(inspect().transactions).toEqual(before.transactions)
    expect(inspect().statements).toEqual(before.statements)
    expect(variances().find((v) => v.id === request.id)).toMatchObject({
      requiresPmDecision: false,
      resolution: record,
    })
    await expect(resolveVariance(pm, request)).rejects.toThrow()
    transaction((db) => {
      const tx = db.transactions.find((t) => t.id === 'out-1A')!
      db.transactions.push({ ...tx, id: 'more' })
    })
    await expect(resolveVariance(pm, request)).rejects.toThrow()
    expect(deduction().version).not.toBe(request.version)
    await resolveVariance(pm, { ...deduction(), decision: 'returnToWarehouse' })
    expect(inspect().varianceDecisions).toHaveLength(2)
  })
})

describe('Version 5 persistence', () => {
  it('restores decisions independently of reports, progress and lines, and accepts older selective snapshots', async () => {
    const signed = await review(control, report(1))
    const record = await resolveVariance(pm, { ...deduction(), decision: 'allowedWaste' })
    const snapshot = await createSnapshot(admin, allSlices)
    const backup = await importSnapshot(admin, await exportSnapshot(admin, snapshot))
    const bad = structuredClone(backup)
    delete bad.data.varianceDecisions
    await expect(importSnapshot(admin, JSON.stringify(bad))).rejects.toThrow()
    await resetDemoData()
    expect(inspect()).toMatchObject({ setupVersion: 7, varianceDecisions: [] })
    const before = inspect()
    await restoreSnapshot(admin, backup, ['warehouse'])
    expect(inspect().varianceDecisions).toEqual([record])
    expect(inspect().reports).toEqual(before.reports)
    expect(inspect().statements).toEqual(before.statements)
    expect(inspect().tasks).toEqual(before.tasks)
    await restoreSnapshot(admin, backup, ['reports', 'statements', 'projects'])
    expect(report(1)).toEqual(signed)
    expect(inspect().statements).toEqual(backup.data.statements)
    expect(inspect().varianceDecisions).toEqual([record])
    delete bad.setupVersion
    const legacy = await importSnapshot(admin, JSON.stringify(bad))
    await restoreSnapshot(admin, legacy, ['warehouse'])
    expect(inspect().varianceDecisions).toEqual([])
    expect(report(1)).toEqual(signed)
  })

  it('preserves revoked grants on a v5 users restore and migrates a default v4 backup', async () => {
    const snapshot = await createSnapshot(admin, ['users'])
    const manager = snapshot.data.roles!.find((r) => r.id === pm.role)!
    manager.permissionIds = manager.permissionIds.filter((p) => p !== 'reviews.approve')
    await restoreSnapshot(admin, snapshot, ['users'])
    await expect(resolveVariance(pm, deduction())).rejects.toThrow()
    delete snapshot.setupVersion
    await restoreSnapshot(admin, snapshot, ['users'])
    expect((await resolveVariance(pm, deduction())).contractorId).toBe('company-wall')
  })

  it.each([true, false])(
    'migrates only unchanged v4 PM defaults, persists across reload and resets cleanly (customized %s)',
    async (custom) => {
      const old = inspect()
      old.setupVersion = 4
      const role = old.roles.find((r) => r.id === pm.role)!
      role.permissionIds = role.permissionIds.filter(
        (p) => p !== 'reviews.approve' && (!custom || p !== 'wbs.read'),
      )
      let json = JSON.stringify({ ...old, varianceDecisions: undefined })
      vi.stubGlobal('localStorage', {
        getItem: () => json,
        setItem: (_: string, value: string) => {
          json = value
        },
      })
      vi.resetModules()
      const db = await import('../src/services/mockDb')
      const services = await import('../src/services/approvals')
      expect(db.inspect().setupVersion).toBe(7)
      expect(
        db
          .inspect()
          .roles.find((r) => r.id === pm.role)
          ?.permissionIds.includes('reviews.approve'),
      ).toBe(!custom)
      if (!custom) await services.resolveVariance(pm, deduction())
      await services.reviewReport(control, { reportId: 'report-1', revision: 0, action: 'approve' })
      vi.resetModules()
      const loaded = await import('../src/services/mockDb')
      expect(loaded.inspect().varianceDecisions).toHaveLength(custom ? 0 : 1)
      expect(loaded.inspect().statements).toHaveLength(2)
      expect(loaded.inspect().reports[1]?.review.status).toBe('approved')
      await loaded.resetDemoData()
      expect(loaded.inspect()).toMatchObject({ setupVersion: 7, varianceDecisions: [] })
      expect(loaded.inspect().roles.find((r) => r.id === pm.role)?.permissionIds).toContain('reviews.approve')
    },
  )
})
