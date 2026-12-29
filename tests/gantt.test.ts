import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/vue-query'
import {
  openGantt,
  saveGantt,
  previewOptimization,
  publishSchedule,
  operationalSchedule,
  buildSchedule,
} from '../src/services/schedule'
import { connectCache } from '../src/services'
import { inspect, resetDemoData, transaction } from '../src/services/mockDb'
import { projectId } from '../src/services/planning'
import { createSnapshot, restoreSnapshot } from '../src/services/backup'
import { openSetup, publishProject } from '../src/services/projects'
import { warehouseAlerts } from '../src/services/warehouse'
import { migrateGanttGrants, ganttEdits } from '../src/services/seedAccess'
import type { Actor, RoleKey } from '../src/types/rbac'
import { applySiteCapacity, calculateCPM, optimizeSchedule } from '../src/engines/scheduler'
import {
  activityList,
  visibleRows,
  timeScale,
  barLayout,
  dependencyPaths,
  rowMetrics,
  verticalWindow,
  horizontalWindow,
  filterDependencyPaths,
} from '../src/engines/ganttLayout'
import type { GanttChange, TaskLink } from '../src/engines/gantt'

const actor = (role: RoleKey): Actor => ({ role, userId: role, projectId })
const control = actor('projectControlManager'),
  reader = actor('projectManager'),
  admin = actor('systemAdmin')
const open = () => openGantt(control)
const save = (change: GanttChange) => saveGantt(control, open().version, change)
const link = (
  predecessorTaskId: string,
  successorTaskId: string,
  type: 'SS' | 'FS' = 'FS',
  lagDays = 0,
): TaskLink => ({
  predecessorTaskId,
  successorTaskId,
  type,
  lagDays,
})
function insert() {
  const [a, b] = open().plan.tasks
  return save({
    kind: 'create',
    input: {
      name: 'بازرسی',
      location: a!.location,
      durationOverride: 4,
      crews: 2,
      links: [link(a!.id, 'new'), link('new', b!.id, 'SS', 2)],
    },
  })
}
beforeEach(resetDemoData)

describe('project task edits', () => {
  it('inserts a manual activity with two links, respects the CPM bounds and removes its links on deletion', () => {
    const result = insert()
    const manual = result.tasks.at(-1)!
    expect(manual).toMatchObject({
      source: 'manual',
      name: 'بازرسی',
      crews: 2,
      location: result.tasks[0]!.location,
    })
    expect(result.schedule.at(-1)).toMatchObject({ es: 1, ef: 5, durationDays: 4 })
    expect(result.schedule[1]!.es).toBe(3)
    const { project, wbs } = open()
    const rows = visibleRows(
      project,
      activityList(project, result, wbs, new Set()),
      { query: '', floor: '', specialty: '', critical: false },
      new Set(),
    )
    expect(rows.slice(2, 5).map((r) => r.id)).toEqual([result.tasks[0]!.id, manual.id, result.tasks[1]!.id])
    const after = save({ kind: 'delete', id: manual.id })
    expect(after.tasks).toHaveLength(60)
    expect(
      after.dependencies.every((d) => ![d.predecessorTaskId, d.successorTaskId].includes(manual.id)),
    ).toBe(true)
  })
  it('preserves task-level crews, start, duration and dependency edits through wizard expansion', () => {
    const [a, b] = open().plan.tasks
    const id = b!.id
    const plan = save({
      kind: 'update',
      id,
      input: { crews: 2, startOffset: 5, durationOverride: 3, links: [link(a!.id, id, 'SS', -2)] },
    })
    expect(plan.schedule[1]).toMatchObject({ es: 5, ef: 8 })
    const { draft, context } = openSetup(control)
    const rebuilt = buildSchedule(draft, context)
    expect(rebuilt.tasks[1]).toMatchObject({ crews: 2, startOffset: 5, durationOverride: 3 })
    expect(
      rebuilt.dependencies.filter((d) => d.predecessorTaskId === id || d.successorTaskId === id),
    ).toEqual([{ ...link(a!.id, id, 'SS', -2), source: 'manual' }])
    expect(
      save({
        kind: 'update',
        id,
        input: { crews: 1, startOffset: null, durationOverride: null, links: [link(a!.id, id, 'FS', 1)] },
      }).schedule[1],
    ).toMatchObject({ es: 2, ef: 3 })
  })
  it('rejects cycles, invalid lag, duplicate edges, foreign endpoints and self-links atomically', () => {
    const [a, b] = open().plan.tasks
    const id = a!.id
    const old = inspect()
    const edge = link(id, b!.id)
    for (const links of [
      [edge, link(b!.id, id)],
      [{ ...edge, lagDays: 1.5 }],
      [edge, edge],
      [link('other', id)],
      [link(id, id)],
    ])
      expect(() => save({ kind: 'update', id, input: { crews: 2, links } })).toThrow()
    expect(inspect()).toStrictEqual(old)
  })
  it('protects operational tasks and rejects illegal placement, offsets, durations and crews', () => {
    const id = insert().tasks.at(-1)!.id
    transaction((db) => {
      db.workOrders[0]!.taskIds.push(id)
    })
    expect(() => save({ kind: 'delete', id })).toThrow(/سابقه/)
    expect(() =>
      save({
        kind: 'create',
        input: {
          name: 'کار',
          location: { floorId: 'x', unitId: 'a', spaceId: 's' },
          crews: 1,
          durationOverride: 1,
        },
      }),
    ).toThrow()
    for (const patch of [
      { crews: 0 },
      { crews: 999 },
      { crews: 1.3 },
      { startOffset: -1 },
      { durationOverride: 0 },
    ])
      expect(() => save({ kind: 'update', id, input: { crews: 1, ...patch } })).toThrow()
  })
})

describe('CPM optimizer', () => {
  it('previews without a write, reports an unreachable target, then replays the same proposal on apply', () => {
    const { version, plan } = open()
    const original = inspect()
    const sim = previewOptimization(control, version, 1)
    expect(sim.targetMet).toBe(false)
    expect(sim.simulatedDurationDays).toBeLessThan(plan.durationDays)
    expect(sim.adjustments.length).toBeGreaterThan(0)
    expect(inspect()).toStrictEqual(original)
    const applied = save({ kind: 'optimize', target: 1 })
    expect(applied).toStrictEqual(sim.plan)
    expect(applied.tasks.every((t) => t.crews <= t.maxCrews)).toBe(true)
    expect(open().plan.schedule).toEqual(applied.schedule)
    expect(() => saveGantt(control, version, { kind: 'optimize', target: 1 })).toThrow(/تغییر/)
  })
  it('recomputes simultaneous site occupancy and avoids completed or fixed-duration tasks', () => {
    const tasks = open()
      .plan.tasks.slice(0, 2)
      .map((t) => ({ ...t, volume: { value: 12, unit: 'm' }, dailyRate: 1, progressPercent: 0, maxCrews: 6 }))
    const network = { tasks, dependencies: [] }
    const result = optimizeSchedule(network, 3, 4)
    expect(result.simulatedDurationDays).toBe(6)
    const trial = tasks.map((t) => ({
      ...t,
      crews: result.adjustments.find((a) => a.taskId === t.id)?.suggestedCrews ?? 1,
    }))
    const plan = calculateCPM(applySiteCapacity({ tasks: trial, dependencies: [] }, 4))
    for (let i = 0; i < plan.durationDays; i++)
      expect(
        plan.tasks.reduce((n, t, k) => n + (t.es <= i && i < t.ef ? trial[k]!.crews : 0), 0),
      ).toBeLessThanOrEqual(4)
    expect(
      optimizeSchedule(
        {
          tasks: [
            { ...tasks[0]!, durationOverride: 12 },
            { ...tasks[1]!, progressPercent: 100 },
          ],
          dependencies: [],
        },
        1,
      ).adjustments,
    ).toEqual([])
  })
})

describe('issue and access', () => {
  it('keeps FF constraints and the issued revision when an inspector saves unchanged settings', () => {
    transaction((db) => {
      db.dependencies[0]!.type = 'FF'
    })
    const issued = publishSchedule(control, open().version)
    const { plan, version } = open()
    const { predecessorTaskId: id } = plan.dependencies[0]!
    const links = plan.dependencies.filter((d) => d.predecessorTaskId === id || d.successorTaskId === id)
    const crews = plan.tasks.find((t) => t.id === id)!.crews
    save({ kind: 'update', id, input: { crews, startOffset: null, durationOverride: null, links } })
    expect(open().version).toBe(version)
    expect(open().project.baseline).toEqual(issued)
    expect(open().plan.dependencies[0]!.type).toBe('FF')
  })
  it('rejects invalid baseline backups and accepts old snapshots without schedule metadata', async () => {
    const old = await createSnapshot(admin, ['projects'])
    publishSchedule(control, open().version)
    const broken = await createSnapshot(admin, ['projects'])
    broken.data.projects![0]!.baseline!.version = 0
    await expect(restoreSnapshot(admin, broken, ['projects'])).rejects.toThrow()
    expect(open().project.baseline?.version).toBe(1)
    await restoreSnapshot(admin, old, ['projects'])
    expect(open().project.baseline).toBeUndefined()
    expect(open().plan.tasks.length).toBe(60)
  })
  it('isolates drafts and warehouse dates until the next publication, including through restore', async () => {
    const issued = publishSchedule(control, open().version)
    expect(issued).toMatchObject({ version: 1, approval: { userId: control.userId, role: control.role } })
    expect(issued.tasks[0]!.startDate).toBe(open().project.startDate)
    const alerts = await warehouseAlerts()
    const old = operationalSchedule()
    save({ kind: 'update', id: issued.tasks[0]!.taskId, input: { crews: 1, startOffset: 30 } })
    expect(open().project.scheduleRevision).not.toBe(issued.revision)
    expect(operationalSchedule()).toEqual(old)
    expect(await warehouseAlerts()).toEqual(alerts)
    const snapshot = await createSnapshot(admin, ['projects'])
    const next = publishSchedule(control, open().version)
    expect(next.version).toBe(2)
    expect(next.tasks[0]!.startDate).not.toBe(issued.tasks[0]!.startDate)
    expect(await warehouseAlerts()).not.toEqual(alerts)
    await restoreSnapshot(admin, snapshot, ['projects'])
    expect(open().project.baseline).toEqual(issued)
    expect(operationalSchedule()).toEqual(old)
  })
  it('protects issued metadata against wizard updates and invalidates caches on publication', async () => {
    const cache = new QueryClient()
    const invalidate = vi.spyOn(cache, 'invalidateQueries')
    const stop = connectCache(cache)
    try {
      const baseline = publishSchedule(control, open().version)
      for (const key of ['warehouseAlerts', 'operationalSchedule', 'gantt'])
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['mehregan', key] })
      const { draft, version } = openSetup(reader)
      delete draft.baseline
      await publishProject(reader, draft, false, version)
      expect(open().project.baseline).toEqual(baseline)
    } finally {
      stop()
      cache.clear()
    }
  })
  it('checks read, update, create, delete, approve, project membership and module state at the service', () => {
    const { plan, version } = openGantt(reader)
    const id = plan.tasks[0]!.id
    expect(() => saveGantt(reader, version, { kind: 'update', id, input: { crews: 1 } })).toThrow(/مجوز/)
    expect(() => saveGantt(reader, version, { kind: 'delete', id })).toThrow(/مجوز/)
    expect(() =>
      saveGantt(reader, version, {
        kind: 'create',
        input: { name: 'کار', location: plan.tasks[0]!.location, durationOverride: 2, crews: 2 },
      }),
    ).toThrow(/مجوز/)
    expect(() => saveGantt(reader, version, { kind: 'optimize', target: 25 })).toThrow(/مجوز/)
    expect(() => previewOptimization(reader, version, 25)).toThrow(/مجوز/)
    expect(() => publishSchedule(reader, version)).toThrow(/مجوز/)
    expect(() => openGantt({ ...control, userId: reader.userId })).toThrow(/مجوز/)
    transaction((db) => {
      const role = db.roles.find((r) => r.id === control.role)!
      role.permissionIds = role.permissionIds.filter((p) => p !== 'gantt.approve')
    })
    expect(() => publishSchedule(control, version)).toThrow(/مجوز/)
    expect(previewOptimization(control, version, 25).targetMet).toBe(true)
    transaction((db) => {
      db.disabledModules.push('gantt')
    })
    expect(open).toThrow(/مجوز/)
  })
  it('only upgrades unchanged default grants', () => {
    const original = inspect().roles.find((r) => r.id === control.role)!
    const legacy = {
      ...original,
      permissionIds: original.permissionIds.filter((p) => !ganttEdits.some((edit) => p === edit)),
    }
    const custom = { ...legacy, permissionIds: ['gantt.read'] }
    migrateGanttGrants([custom])
    expect(custom.permissionIds).toEqual(['gantt.read'])
    migrateGanttGrants([legacy])
    expect(legacy.permissionIds.sort()).toEqual(original.permissionIds.sort())
  })
})

describe('RTL layout', () => {
  it('anchors FS, SS and FF to the correct edges and drops hidden endpoints', () => {
    const { project, plan, wbs, today } = open()
    const list = activityList(project, plan, wbs, new Set())
    const filters = { query: '', floor: '', specialty: '', critical: false }
    const rows = visibleRows(project, list, filters, new Set())
    const [a, b] = list
    const scale = timeScale(project, plan.durationDays, 'day', 520, today, false)
    const bars = barLayout(rows, scale)
    const links = (['FS', 'SS', 'FF'] as const).map((type) => ({
      ...link(a!.id, b!.id),
      type,
      source: 'manual' as const,
    }))
    const paths = dependencyPaths(bars, links)
    expect(paths[0]!.path).toMatch(new RegExp('^M' + bars[2]!.finish + ' .*H' + bars[3]!.start + '$'))
    expect(paths[1]!.path).toMatch(new RegExp('^M' + bars[2]!.start + ' .*H' + bars[3]!.start + '$'))
    expect(paths[2]!.path).toMatch(new RegExp('^M' + bars[2]!.finish + ' .*H' + bars[3]!.finish + '$'))
    for (const hidden of [
      visibleRows(project, list, filters, new Set([rows[1]!.id])),
      visibleRows(project, list, { ...filters, query: b!.task.name }, new Set()),
    ])
      expect(dependencyPaths(barLayout(hidden, scale), links)).toEqual([])
  })

  it('windows vertical rows via prefix sums, culls horizontal RTL viewport, and keeps spanning dependencies', () => {
    const { project, plan, wbs, today } = open()
    const list = activityList(project, plan, wbs, new Set())
    const rows = visibleRows(project, list, { query: '', floor: '', specialty: '', critical: false }, new Set())
    const metrics = rowMetrics(rows)
    expect(metrics.offsets).toHaveLength(rows.length + 1)
    expect(metrics.totalHeight).toBe(rows.length * 44)

    const win = verticalWindow(metrics, 44 * 20, 44 * 8, 4)
    expect(win.start).toBe(16)
    expect(win.end).toBe(32)
    expect(win.offsetY).toBe(16 * 44)
    expect(win.visibleHeight).toBe(16 * 44)

    const hRight = horizontalWindow(0, 600, 5000, 200)
    expect(hRight).toEqual({ minX: 4200, maxX: 5000, width: 800 })
    const hScrolled = horizontalWindow(-2000, 600, 5000, 200)
    expect(hScrolled).toEqual({ minX: 2200, maxX: 3200, width: 1000 })

    const scale = timeScale(project, plan.durationDays, 'day', 520, today, false)
    const bars = barLayout(rows, scale, metrics)
    const firstTask = rows.find((r) => 'task' in r)!
    const lastTask = [...rows].reverse().find((r) => 'task' in r)!
    const spanning = dependencyPaths(bars, [{ ...link(firstTask.id, lastTask.id), source: 'manual' }])
    expect(spanning).toHaveLength(1)
    const midY = metrics.totalHeight / 2
    const kept = filterDependencyPaths(spanning, {
      minX: 0,
      maxX: scale.size,
      minY: midY - 100,
      maxY: midY + 100,
    })
    expect(kept).toHaveLength(1)
    const outsideX = filterDependencyPaths(spanning, {
      minX: scale.size + 500,
      maxX: scale.size + 900,
      minY: 0,
      maxY: metrics.totalHeight,
    })
    expect(outsideX).toEqual([])
  })
})
