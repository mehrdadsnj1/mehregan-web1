import { beforeEach, describe, expect, it } from 'vitest'
import { activityRows } from '../src/composables/useApprovalsVariance'
import { blankLog } from '../src/composables/useSiteSupervisor'
import { activityPlace, extraActivities, futureActivities, samePlace } from '../src/engines/dailyReportRules'
import { activityList } from '../src/engines/ganttLayout'
import { openApprovals, resolveVariance } from '../src/services/approvals'
import { createSnapshot, exportSnapshot, importSnapshot } from '../src/services/backup'
import { newReport, openDailyReports, saveDraft } from '../src/services/dailyReports'
import { inspect, resetDemoData, transaction } from '../src/services/mockDb'
import { date, projectId } from '../src/services/planning'
import { openSetup, publishProject, validateBoqPreview } from '../src/services/projects'
import { buildSchedule, openGantt, publishSchedule } from '../src/services/schedule'
import { openStatements } from '../src/services/statements'
import { openWarehouse } from '../src/services/warehouse'
import type { Actor, RoleKey } from '../src/types/rbac'

const actor = (role: RoleKey): Actor => ({ projectId, userId: role, role })
const pm = actor('projectManager')
const supervisor = actor('siteSupervisor')

beforeEach(resetDemoData)

describe('space labels across operational workspaces', () => {
  it('retains the selection of an issued legacy activity that no longer has a live task', () => {
    const control = actor('projectControlManager')
    publishSchedule(control, openGantt(control).version)
    transaction((db) => {
      db.tasks = db.tasks.filter((t) => t.location.unitId !== '4A' || t.wbsItemId !== 'tile')
    })
    const { context } = openSetup(pm)
    expect(context.protectedSelections).toContainEqual({
      floorTypeId: 'A',
      spaceId: 'A-1',
      wbsActivityId: 'tile',
    })
  })

  it.each(['اتاق خواب ۲ مستر', undefined])('resolves task snapshots and older data (%s)', (spaceName) => {
    const taskId = inspect().statements[0]!.taskId
    transaction((db) => {
      const task = db.tasks.find((t) => t.id === taskId)!
      if (spaceName) task.spaceName = spaceName
      else delete task.spaceName
    })
    const expected = spaceName ?? 'پذیرایی'
    const { project, plan, wbs } = openGantt(pm)
    const row = activityList(project, plan, wbs, new Set()).find((r) => r.id === taskId)!
    expect(row.space).toBe(expected)
    expect(row.label).toContain(expected)

    const warehouse = openWarehouse(actor('warehouseKeeper'))
    expect(warehouse.checkoutTasks.find((t) => t.value === taskId)?.activity).toContain(expected)
    const movement = warehouse.movements.find((t) => t.type === 'OUT' && t.taskId === taskId)
    expect(movement?.target).toContain(expected)

    const daily = openDailyReports(supervisor)
    const task = daily.tasks.find((r) => r.task.id === taskId)!.task
    const label = activityPlace(daily.places, task.location, task.spaceName)
    expect(label).toBe('طبقه ۱ · واحد ۱A · ' + expected)
    const reviews = openApprovals(pm)
    const report = reviews.reports.find((r) => r.taskLogs.some((l) => l.taskId === taskId))!
    expect(activityRows(reviews, report)[0]?.place).toBe(label)
    const variance = reviews.variances.find((v) => v.taskId === taskId)!
    expect(variance.place).toBe(label)
    resolveVariance(pm, {
      id: variance.id,
      version: variance.version,
      decision: 'deductFromStatement',
      explanation: 'کسر پرت غیرمجاز از صورت‌وضعیت',
    })
    const statements = openStatements(pm)
    expect(statements.rows[0]?.placeLabel).toBe(label)
    expect(statements.deductions[0]?.placeLabel).toBe(label)
  })
})

describe('daily extra activities', () => {
  it('protects an explicitly chosen WBS activity without a BOQ line and preserves its own extra ID', async () => {
    const location = { floorId: 'f1', unitId: '1A', spaceId: 'A-1' }
    const data = openDailyReports(supervisor)
    const report = newReport(data, supervisor, date(1))
    report.taskLogs.push({
      ...blankLog(data, 'extra:pipe', location),
      id: 'pipe-log',
      title: 'عنوان موقت',
      wbsItemId: 'plumbing',
      justification: 'تغییر نقشه',
      description: 'لوله‌کشی طبق نقشه',
      quantity: { value: 1, unit: 'مترطول' },
    })
    expect(() => saveDraft(supervisor, report)).toThrow(/فعالیت‌های انتخابی/)
    transaction((db) => {
      db.projects[0]!.unitTypes[0]!.spaces[0]!.wbsItemIds.push('plumbing')
    })
    const saved = saveDraft(supervisor, report)
    expect(saved.taskLogs[0]).toMatchObject({
      taskId: 'extra:pipe',
      wbsItemId: 'plumbing',
      title: 'لوله‌کشی آب',
    })
    const admin = actor('systemAdmin')
    const backup = await createSnapshot(admin, ['reports'])
    const upload = await importSnapshot(admin, await exportSnapshot(admin, backup))
    const restored = upload.data.reports!.find((r) => r.id === saved.id)!
    expect(restored.taskLogs[0]?.wbsItemId).toBe('plumbing')
    saved.taskLogs[0]!.quantity.unit = 'عدد'
    expect(() => saveDraft(supervisor, saved)).toThrow(/فعالیت‌های انتخابی/)
    delete saved.taskLogs[0]!.wbsItemId
    expect(() => saveDraft(supervisor, saved)).toThrow(/فعالیت مازاد/)

    const { draft, context, version } = openSetup(pm)
    expect(context.protectedSelections).toContainEqual({
      floorTypeId: 'A',
      spaceId: 'A-1',
      wbsActivityId: 'plumbing',
    })
    expect(buildSchedule(draft, context).tasks).toHaveLength(60)
    draft.unitTypes[0]!.spaces[0]!.wbsItemIds.pop()
    const conflict = { status: 409, code: 'PROTECTED_ACTIVITY' }
    expect(() => buildSchedule(draft, context)).toThrow(expect.objectContaining(conflict))
    expect(() => validateBoqPreview(pm, draft, version)).toThrow(expect.objectContaining(conflict))
    await expect(publishProject(pm, draft, false, version)).rejects.toMatchObject(conflict)
  })

  it('offers the selected WBS for the exact space even without a scheduled quantity', () => {
    transaction((db) => {
      db.projects[0]!.unitTypes[0]!.spaces.push({
        id: 'kitchen',
        name: 'آشپزخانه',
        number: 1,
        sortOrder: 1,
        wbsItemIds: ['plumbing'],
      })
    })
    const data = openDailyReports(supervisor)
    const location = { floorId: 'f1', unitId: '1A', spaceId: 'kitchen' }
    expect(extraActivities(data, location)).toEqual([
      { id: 'plumbing', name: 'لوله‌کشی آب', unit: 'مترطول', specialty: 'لوله‌کش' },
    ])
    for (const change of [{ floorId: 'f2' }, { unitId: '1B' }, { spaceId: '' }])
      expect(extraActivities(data, { ...location, ...change })).toEqual([])
    expect(extraActivities(data, { ...location, spaceId: 'A-1' }).map((a) => a.id)).not.toContain('plumbing')
  })

  it('falls back to matching tasks on older APIs and excludes past, finished and logged future work', () => {
    const data = openDailyReports(supervisor)
    const location = { floorId: 'f3', unitId: '3A', spaceId: 'A-1' }
    const place = data.places.find((p) => samePlace(p, location))!
    delete place.activities
    const rows = data.tasks.filter((r) => samePlace(r.task.location, location))
    expect(extraActivities(data, location).map((a) => a.id)).toEqual(rows.map((r) => r.task.wbsItemId))
    place.activities = []
    expect(extraActivities(data, location)).toEqual([])
    const draft = newReport(data, supervisor, date(0))
    rows.forEach((r) => (r.start = date(1)))
    rows[0]!.start = date(0)
    rows[1]!.task.progressPercent = 100
    draft.taskLogs.push({ ...data.reports[0]!.taskLogs[0]!, location, taskId: rows[2]!.task.id })
    expect(futureActivities(data.tasks, draft, location).map((a) => a.value)).toEqual(
      rows.slice(3).map((r) => r.task.id),
    )
  })
})
