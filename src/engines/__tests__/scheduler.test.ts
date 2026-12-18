import { describe, expect, it } from 'vitest'
import type { ExecutionMode, Project, ProjectTask, TaskDependency } from '../../types/project'
import type { DependencyType, MasterWbsItem } from '../../types/wbs'
import { calculateCPM, calculateDuration, expandProject, optimizeSchedule } from '../scheduler'

function task(id: string, days: number, maxCrews = 1) {
  return {
    id, name: id, projectId: 'p', source: 'manual' as const,
    location: { floorId: 'f1', unitId: 'u1', spaceId: 's' },
    volume: { value: days, unit: 'm²' }, dailyRate: 1, crews: 1, maxCrews,
    progressPercent: 0, requiredMaterials: [], spaceReady: true,
  } satisfies ProjectTask
}

function edge(from: string, to: string, type: DependencyType = 'FS', lagDays = 0): TaskDependency {
  return { predecessorTaskId: from, successorTaskId: to, type, lagDays, source: 'manual' }
}

const wbs: MasterWbsItem[] = ['wall', 'paint'].map(id => ({
  id, kind: 'activity', code: id, parentId: null, specialty: id, spaceTypes: ['کل واحد'], name: id, unit: 'm²', prerequisites: [],
  productivity: { averageDailyRate: 25, minimumDailyRate: 20, baseCrew: [{ trade: id, count: 1 }] },
}))
const links = [{ predecessorId: 'wall', successorId: 'paint', type: 'FS' as const, lagDays: 0 }]

function project(unitMode: ExecutionMode = 'parallel', floorMode: ExecutionMode = 'parallel'): Project {
  return {
    id: 'p', name: 'مهرگان', startDate: '1404/1/1',
    unitTypes: [{ id: 'A', name: 'A', kind: 'private', spaces: [
      { id: 's', name: 'room', number: 1, wbsItemIds: ['wall', 'paint'] },
    ] }],
    floorGroups: [{
      id: 'group', unitMode, floorMode, unitsPerFloor: [{ unitTypeId: 'A', count: 2 }],
      floors: [1, 2].map(number => ({ id: 'f' + number, number, units: [] })),
    }],
    boq: wbs.map(item => ({
      unitTypeId: 'A', spaceId: 's', wbsItemId: item.id, quantity: { value: 50, unit: 'm²' },
    })),
  }
}

describe('duration and expansion', () => {
  it.each([[0, 25, 1, 1], [51, 25, 2, 2], [50, 20, 1, 3], [2.1, 0.3, 1, 7]])(
    'rounds %d at rate %d with %d crews to %d days', (volume, rate, count, days) => {
      expect(calculateDuration(volume, rate, count)).toBe(days)
    })
  it.each([[-1, 1, 1], [1, 0, 1], [1, NaN, 1], [1, 1, 0], [1, 1, 1.5], [Infinity, 1, 1]])(
    'rejects invalid duration inputs %d/%d/%d', (v, r, c) => {
      expect(() => calculateDuration(v, r, c)).toThrow(RangeError)
    })

  it.each([
    ['parallel', 'parallel', 4], ['serial', 'parallel', 8],
    ['parallel', 'serial', 8], ['serial', 'serial', 16],
  ] as const)('expands %s units and %s floors', (unitMode, floorMode, expected) => {
    const network = expandProject(project(unitMode, floorMode), wbs, links)
    expect(network.tasks).toHaveLength(8)
    expect(new Set(network.tasks.map(t => t.location.unitId)).size).toBe(4)
    expect(calculateCPM(network).durationDays).toBe(expected)
  })

  it('uses explicit units when present and applies minimum productivity and crew settings', () => {
    const input = project()
    input.floorGroups[0]!.floors[0]!.units = [{ id: 'original', unitTypeId: 'A', label: '۱' }]
    const network = expandProject(input, wbs, links, {
      productivity: 'minimum', assignments: new Map([['wall', { crews: 2, maxCrews: 3 }]]),
    })
    expect(network.tasks).toHaveLength(6)
    expect(network.tasks[0]).toMatchObject({ location: { unitId: 'original' }, dailyRate: 20, crews: 2 })
    expect(calculateCPM(network).durationDays).toBe(5)
  })

  it('pipelines separate trades across units and floors without overlapping the same crew', () => {
    const network = expandProject(project(), wbs, links, { crewContinuity: true })
    const result = calculateCPM(network)
    expect(network.dependencies.filter(d => d.source === 'crewContinuity')).toHaveLength(6)
    expect(result.tasks.map(t => t.es)).toEqual([0, 2, 2, 4, 4, 6, 6, 8])
    expect(result.durationDays).toBe(10)
  })

  it('chains a trade across different unit types while respecting distinct contractor crews', () => {
    const p = project()
    p.unitTypes.push({ ...p.unitTypes[0]!, id: 'B' })
    p.boq[1]!.unitTypeId = 'B'
    p.floorGroups[0]!.unitsPerFloor = [{ unitTypeId: 'A', count: 1 }, { unitTypeId: 'B', count: 1 }]
    const sameTrade = wbs.map(item => item.kind === 'group' ? item : {
      ...item, productivity: { ...item.productivity, baseCrew: [{ trade: 'finishing', count: 1 }] },
    })
    const shared = expandProject(p, sameTrade, [], { crewContinuity: true })
    expect(calculateCPM(shared).durationDays).toBe(8)
    const assignments = new Map(wbs.map(item => [item.id, { crewId: item.id, crews: 1, maxCrews: 1 }]))
    const split = expandProject(p, sameTrade, [], { crewContinuity: true, assignments })
    expect(calculateCPM(split).durationDays).toBe(4)
  })

  it('replaces an automatic FS with manual SS and inserts work between two WBS activities', () => {
    const p = project()
    const base = expandProject(p, wbs, links)
    const a = base.tasks[0]!.id
    const b = base.tasks[1]!.id
    const override = expandProject(p, wbs, links, { manualLinks: [edge(a, b, 'SS', 1)] })
    expect(calculateCPM(override).tasks[1]!.es).toBe(1)
    const inserted = expandProject(p, wbs, links, {
      manualTasks: [task('inspection', 3)],
      manualLinks: [edge(a, 'inspection'), edge('inspection', b, 'FS', 1)],
    })
    expect(calculateCPM(inserted).tasks[1]!.es).toBe(6)
  })

  it('rejects unknown BOQ activities', () => {
    expect(() => expandProject(project(), [], [])).toThrow(/BOQ/)
  })
})

describe('CPM', () => {
  it('calculates both passes for a fork and join, regardless of input order', () => {
    const result = calculateCPM({
      tasks: [task('d', 1), task('a', 2), task('b', 5), task('c', 2)],
      dependencies: [edge('a', 'b'), edge('a', 'c'), edge('b', 'd'), edge('c', 'd')],
    })
    expect(result.durationDays).toBe(8)
    expect(result.tasks.map(t => [t.es, t.ef, t.ls, t.lf, t.totalFloat, t.isCritical])).toEqual([
      [7, 8, 7, 8, 0, true], [0, 2, 0, 2, 0, true],
      [2, 7, 2, 7, 0, true], [2, 4, 5, 7, 3, false],
    ])
  })

  it.each([['FS', 2, 7], ['SS', 2, 2], ['FF', 1, 4], ['FS', -2, 3]] as const)(
    'handles %s with lag %d', (type, lag, es) => {
      const result = calculateCPM({ tasks: [task('a', 5), task('b', 2)], dependencies: [edge('a', 'b', type, lag)] })
      expect(result.tasks[1]!.es).toBe(es)
      expect(result.durationDays).toBe(Math.max(5, es + 2))
      expect(result.tasks[0]!.ls).toBe(0)
    })

  it('handles empty networks and rejects cycles, missing endpoints, duplicates and overcapacity', () => {
    const tasks = [task('a', 1), task('b', 2)]
    expect(calculateCPM({ tasks: [], dependencies: [] }).durationDays).toBe(0)
    expect(() => calculateCPM({ tasks, dependencies: [edge('a', 'b'), edge('b', 'a')] })).toThrow(/cycle/)
    expect(() => calculateCPM({ tasks, dependencies: [edge('a', 'c')] })).toThrow(/endpoint/)
    expect(() => calculateCPM({ tasks: [...tasks, task('a', 4)], dependencies: [] })).toThrow(/Duplicate/)
    expect(() => calculateCPM({ tasks: [task('a', 1, 0)], dependencies: [] })).toThrow(/capacity/)
  })
})

describe('crew optimization', () => {
  it('meets 400 → 200 without exceeding the goal unnecessarily or modifying input', () => {
    const tasks = [Object.freeze(task('a', 400, 8)), task('b', 100, 4)]
    const result = optimizeSchedule({ tasks, dependencies: [] }, 200)
    expect(result).toMatchObject({ originalDurationDays: 400, simulatedDurationDays: 200, targetMet: true })
    expect(result.adjustments).toEqual([{ taskId: 'a', suggestedCrews: 2, daysSaved: 200 }])
    expect(tasks[0]!.crews).toBe(1)
  })

  it('compresses tied paths and discovers newly critical tasks', () => {
    const tasks = [task('a', 12, 4), task('b', 12, 4), task('c', 8, 2)]
    const result = optimizeSchedule({ tasks, dependencies: [] }, 4)
    expect(result.simulatedDurationDays).toBe(4)
    expect(result.adjustments.map(a => a.suggestedCrews)).toEqual([3, 3, 2])
  })

  it('reports the capacity limit and avoids proposals on already short paths', () => {
    const network = { tasks: [task('a', 17, 2), task('b', 10, 4)], dependencies: [] }
    expect(optimizeSchedule(network, 4)).toMatchObject({ targetMet: false, simulatedDurationDays: 9 })
    expect(optimizeSchedule(network, 20).adjustments).toEqual([])
    expect(() => optimizeSchedule(network, 0)).toThrow(RangeError)
  })

  it('keeps a finish-constrained task long enough to avoid delaying its SS successor', () => {
    const tasks = [task('a', 10), task('b', 10, 10), task('c', 12, 2)]
    const dependencies = [edge('a', 'b', 'FF'), edge('b', 'c', 'SS')]
    const result = optimizeSchedule({ tasks, dependencies }, 10)
    expect(result.simulatedDurationDays).toBe(10)
    expect(result.adjustments).toEqual([{ taskId: 'c', suggestedCrews: 2, daysSaved: 6 }])
  })

  it('skips count plateaus and does not waste crews on an immutable parallel bottleneck', () => {
    const base = { ...task('a', 5, 5), crews: 3 }
    expect(optimizeSchedule({ tasks: [base], dependencies: [] }, 1).adjustments[0]!.suggestedCrews).toBe(5)
    expect(optimizeSchedule({ tasks: [base, task('b', 2)], dependencies: [] }, 1).adjustments).toEqual([])
  })
})
