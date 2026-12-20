import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { QueryClient } from '@tanstack/vue-query'
import { connectCache } from '../src/services'
import { inspect, resetDemoData, save, transaction } from '../src/services/mockDb'
import { openDailyReports, newReport, saveDraft, submitReport } from '../src/services/dailyReports'
import { checkOut, checkConsumption, openWarehouse } from '../src/services/warehouse'
import { inspectActivity } from '../src/engines/dailyReportRules'
import { createSnapshot, importSnapshot, exportSnapshot, restoreSnapshot } from '../src/services/backup'
import { date, projectId } from '../src/services/planning'
import { compress } from '../src/composables/useImageUpload'
import { publishSchedule } from '../src/services/schedule'
import type { DailyReport, DailyTaskLog } from '../src/types/dailyReport'

const supervisor = { role: 'siteSupervisor', userId: 'siteSupervisor', projectId } as const
const keeper = { role: 'warehouseKeeper', userId: 'warehouseKeeper', projectId } as const
const admin = { role: 'systemAdmin', userId: 'systemAdmin', projectId } as const
const pm = { role: 'projectManager', userId: 'projectManager', projectId } as const
const workspace = () => openDailyReports(supervisor)
const missing = 'منابع مصرفی از انبار خروج نشده است'
const low = 'مقدار خروجی انبار کمتر از مصرف گزارش‌شده است'
function ceiling(unit = '3A') {
  return workspace().tasks.find((r) => r.task.wbsItemId === 'ceiling' && r.task.location.unitId === unit)!
    .task
}
function panel(value: number) {
  return { itemId: 'panel', quantity: { value, unit: 'برگ' } }
}
function report(day = 1, value = 5): DailyReport {
  const task = ceiling()
  const draft = newReport(workspace(), supervisor, date(day))
  const log: DailyTaskLog = {
    id: 'log-' + day,
    taskId: task.id,
    source: 'workOrder',
    location: task.location,
    contractorId: task.contractorId!,
    contractorName: 'سقف نو',
    trade: 'نصاب کناف',
    workerCount: 3,
    hoursWorked: 8,
    description: 'نصب پنل',
    status: 'inProgress',
    quantity: { value: 10, unit: task.volume.unit },
    materialsConsumed: [panel(value)],
  }
  draft.taskLogs.push(log)
  return draft
}
function issue(quantity = 5, taskId = ceiling().id, unitId = '3A') {
  return checkOut(keeper, { floorId: 'f3', unitId, taskId, itemId: 'panel', quantity, recipient: 'سقف نو' })
}
function extra(day = 1) {
  const r = report(day)
  Object.assign(r.taskLogs[0]!, {
    source: 'extra',
    taskId: 'extra:repair',
    title: 'اصلاح سقف',
    justification: 'دستور کار جدید',
  })
  return r
}
beforeEach(resetDemoData)
afterEach(() => vi.unstubAllGlobals())

describe('site progress and cumulative warehouse checkout', () => {
  it('prevents submission and completion in a draft before any issue, even with no consumption lines', () => {
    const r = report()
    const before = inspect()
    expect(() => submitReport(supervisor, r)).toThrow(missing)
    r.taskLogs[0]!.materialsConsumed = []
    r.taskLogs[0]!.status = 'completed'
    expect(() => saveDraft(supervisor, r)).toThrow(missing)
    expect(inspect()).toEqual(before)
  })
  it('ignores future, wrong-project, wrong-floor, wrong-unit and wrong-task OUT documents', () => {
    const r = report(1)
    const tx = issue()
    if (tx.type !== 'OUT') throw new Error()
    transaction((db) => {
      db.transactions = db.transactions.filter((t) => t.id !== tx.id)
      db.transactions.push(
        { ...tx, id: 'floor', floorId: 'f4' },
        { ...tx, id: 'unit', unitId: '3B' },
        { ...tx, id: 'project', projectId: 'another' },
        { ...tx, id: 'task', taskId: 'other' },
        { ...tx, id: 'later', date: date(2) },
      )
    })
    expect(() => submitReport(supervisor, r)).toThrow(missing)
    r.taskLogs[0]!.location = { ...r.taskLogs[0]!.location, unitId: '3B' }
    expect(() => submitReport(supervisor, r)).toThrow(/مطابقت/)
  })
  it('unlocks immediately after split issues to the exact location and invalidates the workspace', () => {
    const r = report(),
      log = r.taskLogs[0]!
    const state = () => inspectActivity(workspace(), log, r.date)
    const cache = new QueryClient(),
      stop = connectCache(cache)
    const spy = vi.spyOn(cache, 'invalidateQueries')
    try {
      issue(20, ceiling('3B').id, '3B')
      expect(state().check.reason).toBe(missing)
      issue(2)
      expect(state().check.reason).toBe(low)
      expect(() => submitReport(supervisor, r)).toThrow(low)
      issue(3)
      expect(state().materials[0]).toMatchObject({ required: 15, issued: 5, prior: 0, remaining: 5 })
      expect(state().check.blocked).toBe(false)
      expect(spy).toHaveBeenCalledWith({ queryKey: ['mehregan', 'dailyReports'] })
      expect(submitReport(supervisor, r).warehouseTransactionIds).toHaveLength(2)
      expect(spy).toHaveBeenCalledWith({ queryKey: ['mehregan', 'operationalSchedule'] })
    } finally {
      stop()
      cache.clear()
    }
  })
  it('links only the matching OUT documents, even when other units checked out on the report day', () => {
    const r = report(1)
    const earlier = issue(2)
    transaction((db) => {
      db.today = r.date
    })
    issue(7, ceiling('3B').id, '3B')
    const today = issue(3)
    const saved = submitReport(supervisor, r)
    expect(saved.warehouseTransactionIds).toEqual([earlier.id, today.id])
  })
  it('carries earlier issues forward across Jalali months and includes all prior posted consumption', () => {
    issue(7)
    const first = saveDraft(supervisor, report(1, 5))
    expect(inspectActivity(workspace(), report(6).taskLogs[0]!, date(6)).materials[0]?.prior).toBe(0)
    submitReport(supervisor, first)
    const next = report(6, 3)
    const log = next.taskLogs[0]!
    expect(inspectActivity(workspace(), log, next.date)).toMatchObject({
      previous: 10,
      total: 20,
      materials: [{ prior: 5, remaining: 2 }],
    })
    expect(() => submitReport(supervisor, next)).toThrow(low)
    log.materialsConsumed = [panel(2)]
    expect(submitReport(supervisor, next).review.status).toBe('submitted')
  })
  it('protects later posted usage from backdated double spending', () => {
    issue(7)
    submitReport(supervisor, report(6, 5))
    expect(() => submitReport(supervisor, report(1, 3))).toThrow(low)
  })
  it('uses the issued baseline with live progress and validates the remaining BOQ', () => {
    const actor = { role: 'projectControlManager', userId: 'projectControlManager', projectId } as const
    const project = inspect().projects[0]!
    publishSchedule(actor, JSON.stringify([projectId, project.scheduleRevision ?? 0, project.baseline?.id]))
    const target = ceiling()
    transaction((db) => {
      const row = db.tasks.find((t) => t.id === target.id)!
      row.name = 'برنامه ویرایش شده'
      row.progressPercent = 80
    })
    expect(ceiling()).toMatchObject({ name: target.name, progressPercent: 80 })
    issue()
    expect(() => submitReport(supervisor, report())).toThrow(/متره/)
  })
  it('rejects invalid quantities, crew sizes, duplicate logs, missing actuals and units', () => {
    issue(8)
    for (const n of [0, -1, Infinity, NaN, 31]) {
      const r = report()
      r.taskLogs[0]!.quantity.value = n
      expect(() => saveDraft(supervisor, r)).toThrow()
    }
    const r = report(),
      log = r.taskLogs[0]!
    log.workerCount = 1.5
    expect(() => submitReport(supervisor, r)).toThrow(/نیرو/)
    log.workerCount = 1
    log.materialsConsumed[0]!.quantity.unit = 'عدد'
    expect(() => submitReport(supervisor, r)).toThrow(/واحد/)
    log.materialsConsumed = []
    expect(() => submitReport(supervisor, r)).toThrow(/مصرف واقعی/)
    r.taskLogs.push({ ...log, id: 'second' })
    expect(() => submitReport(supervisor, r)).toThrow(/تکراری/)
  })
})

describe('daily workflow and permissions', () => {
  it('keeps editable drafts, rejects stale saves and signs exactly once without updating Gantt', () => {
    const before = inspect().tasks
    const draft = saveDraft(supervisor, report())
    issue()
    const change = saveDraft(supervisor, draft)
    expect(() => submitReport(supervisor, draft)).toThrow()
    const sent = submitReport(supervisor, change)
    expect(sent.review).toMatchObject({
      status: 'submitted',
      approvals: [{ role: 'siteSupervisor', userId: supervisor.userId }],
    })
    expect(inspect().tasks).toEqual(before)
    for (const r of workspace().reports.filter((r) => r.review.status !== 'draft')) {
      expect(() => saveDraft(supervisor, { ...r, review: { status: 'draft', approvals: [] } })).toThrow()
      expect(() => submitReport(supervisor, r)).toThrow()
    }
    expect(() => submitReport(supervisor, report())).toThrow(/قبلاً/)
  })
  it('retains the return reason while editing, releases old consumption and rechecks on resubmission', async () => {
    issue()
    const sent = submitReport(supervisor, report())
    transaction((db) => {
      db.reports.find((r) => r.id === sent.id)!.review = {
        status: 'returned',
        approvals: [],
        remarks: 'مقدار را اصلاح کنید',
      }
    })
    const returned = workspace().reports.find((r) => r.id === sent.id)!
    expect((await checkConsumption(report(2).taskLogs[0]!, date(2))).blocked).toBe(false)
    returned.taskLogs[0]!.notes = 'اصلاح شد'
    const revised = saveDraft(supervisor, returned)
    expect(revised.review).toEqual(returned.review)
    await createSnapshot(admin, ['reports'])
    expect(submitReport(supervisor, revised).review.status).toBe('submitted')
  })
  it('guards reads, writes, membership, ownership, module toggles and granular changes', () => {
    const r = report()
    expect(openDailyReports(pm).reports).toHaveLength(4)
    expect(() => saveDraft(pm, { ...r, supervisorId: pm.userId })).toThrow()
    expect(() => openDailyReports(keeper)).toThrow()
    expect(() => openDailyReports({ ...supervisor, projectId: 'unknown' })).toThrow()
    expect(() => saveDraft(supervisor, { ...r, supervisorId: 'someone' })).toThrow()
    const draft = saveDraft(supervisor, r)
    transaction((db) => {
      const role = db.roles.find((r) => r.id === supervisor.role)!
      role.permissionIds = role.permissionIds.filter((p) => p !== 'dailyReports.update')
    })
    expect(() => saveDraft(supervisor, draft)).toThrow(/مجوز/)
    expect(() => submitReport(supervisor, draft)).toThrow(/مجوز/)
    transaction((db) => db.disabledModules.push('dailyReports'))
    expect(() => openDailyReports(supervisor)).toThrow()
    expect(() => saveDraft(supervisor, report(2))).toThrow()
  })
})

describe('extra work, photos and persistence', () => {
  it('lets Warehouse allocate a separate extra activity without touching scheduled materials', async () => {
    issue()
    const before = inspect().tasks
    const saved = saveDraft(supervisor, extra())
    expect(() => submitReport(supervisor, saved)).toThrow(missing)
    expect(openWarehouse(keeper).checkoutTasks.find((t) => t.value === 'extra:repair')?.label).toContain(
      'اصلاح سقف',
    )
    issue(5, 'extra:repair')
    expect((await checkConsumption(saved.taskLogs[0]!, saved.date)).blocked).toBe(false)
    expect(submitReport(supervisor, saved).taskLogs[0]).toMatchObject({
      source: 'extra',
      justification: 'دستور کار جدید',
    })
    expect(inspect().tasks).toEqual(before)
  })
  it('compresses, previews and restores up to four site photos with task and location metadata', async () => {
    const imageUrl = 'data:image/webp;base64,UklGRg=='
    const bitmap = { width: 1920, height: 1280, close: vi.fn() }
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: vi.fn() }),
      toDataURL: vi
        .fn()
        .mockReturnValueOnce('data:image/webp;base64,' + 'a'.repeat(136000))
        .mockReturnValue(imageUrl),
    }
    vi.stubGlobal('createImageBitmap', async () => bitmap)
    vi.stubGlobal('document', { createElement: () => canvas })
    const encoded = await compress(new File(['image'], 'work.png', { type: 'image/png' }), 'sitePhoto')
    expect(canvas).toMatchObject({ width: 960, height: 640 })
    expect(canvas.toDataURL).toHaveBeenCalledTimes(2)
    expect(bitmap.close).toHaveBeenCalled()
    const r = extra(),
      log = r.taskLogs[0]!
    log.materialsConsumed = []
    r.media = Array.from({ length: 4 }, (_, i) => ({
      id: String(i),
      taskId: log.taskId,
      caption: 'عکس کارگاه',
      location: log.location,
      imageUrl: encoded,
    }))
    expect(() =>
      saveDraft(supervisor, { ...r, media: [...r.media, { ...r.media[0]!, id: 'more' }] }),
    ).toThrow(/۴/)
    expect(() =>
      saveDraft(supervisor, { ...r, media: [{ ...r.media[0]!, imageUrl: 'data:text/html;base64,QQ==' }] }),
    ).toThrow()
    const sent = submitReport(supervisor, r)
    const snapshot = await createSnapshot(admin, ['reports'])
    const uploaded = await importSnapshot(admin, await exportSnapshot(admin, snapshot))
    await resetDemoData()
    expect(workspace().reports.find((row) => row.id === sent.id)).toBeUndefined()
    issue()
    const before = inspect().transactions
    await restoreSnapshot(admin, uploaded, ['reports'])
    expect(workspace().reports.find((row) => row.id === sent.id)).toEqual(sent)
    expect(inspect().transactions).toEqual(before)
    for (const domain of ['reports', 'workOrders'] as const) {
      // @ts-expect-error Runtime callers cannot write these domains either.
      await expect(save(domain, [])).rejects.toThrow()
    }
  })
  it('rolls back a quota failure, then persists a draft across reload', async () => {
    const r = report(),
      before = inspect()
    let json = ''
    const setItem = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new DOMException('Full', 'QuotaExceededError')
      })
      .mockImplementation((_: string, v: string) => (json = v))
    vi.stubGlobal('localStorage', { setItem, getItem: () => json })
    expect(() => saveDraft(supervisor, r)).toThrow(/فضای ذخیره/)
    expect(inspect()).toStrictEqual(before)
    const saved = saveDraft(supervisor, r)
    vi.resetModules()
    const reopened = await import('../src/services/mockDb')
    expect(reopened.inspect().reports.find((row) => row.id === saved.id)).toEqual(saved)
  })
  it('migrates only unchanged supervisor grants and resolves legacy report and issue links', async () => {
    const legacy = inspect()
    legacy.setupVersion = 3
    const role = legacy.roles.find((r) => r.id === supervisor.role)!
    role.permissionIds = role.permissionIds.filter((p) => p !== 'dailyReports.update')
    for (const r of legacy.reports) delete r.supervisorId
    for (const t of legacy.transactions) if (t.type === 'OUT') delete t.floorId
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(legacy) })
    vi.resetModules()
    const migrated = (await import('../src/services/mockDb')).inspect()
    expect(migrated.roles.find((r) => r.id === supervisor.role)?.permissionIds).toContain(
      'dailyReports.update',
    )
    expect(migrated.reports[3]?.supervisorId).toBe(supervisor.userId)
    expect(migrated.transactions.at(-1)).toMatchObject({ floorId: 'f2' })
    role.permissionIds = ['dailyReports.read']
    vi.resetModules()
    const custom = (await import('../src/services/mockDb')).inspect()
    expect(custom.roles.find((r) => r.id === supervisor.role)?.permissionIds).toEqual(['dailyReports.read'])
  })
})
