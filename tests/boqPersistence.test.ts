import { beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeMatrix, selectionHash, withMatrix } from '../src/engines/boqExpansion'
import { createSnapshot, exportSnapshot, importSnapshot, restoreSnapshot } from '../src/services/backup'
import { inspect, resetDemoData, transaction } from '../src/services/mockDb'
import { area, projectId } from '../src/services/planning'
import { openSetup, publishProject, validateBoqPreview } from '../src/services/projects'
import { buildSchedule, openGantt, publishSchedule } from '../src/services/schedule'
import type { Project, ProjectTask } from '../src/types/project'

const pm = { role: 'projectManager', userId: 'projectManager', projectId } as const
const admin = { role: 'systemAdmin', userId: 'systemAdmin', projectId } as const
const control = { role: 'projectControlManager', userId: 'projectControlManager', projectId } as const
const target = { floorId: 'f4', unitId: '4A', spaceId: 'A-1', wbsItemId: 'tile' }
beforeEach(resetDemoData)

function stripMatrix(project: Project, tasks: ProjectTask[]) {
  delete project.selectionHash
  delete project.matrixRevision
  delete project.boqOverrides
  for (const type of project.unitTypes) for (const space of type.spaces) delete space.sortOrder
  for (const task of tasks) delete task.spaceName
}

describe('BOQ version 8 persistence', () => {
  it('migrates a v7 local database once while keeping mixed floors, tasks and operational references', async () => {
    transaction((db) => {
      db.projects[0]!.name = 'نام سفارشی'
    })
    const expected = inspect()
    const legacy = inspect()
    legacy.setupVersion = 7
    stripMatrix(legacy.projects[0]!, legacy.tasks)
    let data = JSON.stringify(legacy)
    vi.stubGlobal('localStorage', {
      getItem: () => data,
      setItem: (_: string, value: string) => {
        data = value
      },
    })
    try {
      vi.resetModules()
      const db = await import('../src/services/mockDb')
      expect(db.inspect().tasks).toHaveLength(60)
      expect(db.inspect()).toStrictEqual(expected)
      db.transaction(() => {})
      vi.resetModules()
      expect((await import('../src/services/mockDb')).inspect()).toStrictEqual(expected)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('binds a creation session to its own draft and keeps the first template valid after publishing', async () => {
    const { draft, version } = openSetup(pm, true)
    const other = openSetup(pm, true)
    expect(() => validateBoqPreview(pm, other.draft, version)).toThrow(
      expect.objectContaining({ status: 409, code: 'STALE_SETUP' }),
    )
    draft.name = 'پروژه جدید'
    draft.code = 'P-2'
    const type = draft.unitTypes[0]!
    const space = type.spaces[1]!
    space.name = 'آشپزخانه'
    draft.boq.push({ unitTypeId: type.id, spaceId: space.id, wbsItemId: 'tile', quantity: area(50) })
    const template = withMatrix(draft)
    await publishProject(pm, draft, true, version)
    expect(template.matrixRevision).toBe(1)
    expect(inspect().projects[1]).toMatchObject({ matrixRevision: 1, selectionHash: template.selectionHash })
  })

  it('round trips a sparse override and advances the revision only for a matrix change', async () => {
    const { draft, version } = openSetup(pm)
    const original = inspect()
    draft.boqOverrides = [{ ...target, quantity: area(31.5) }]
    draft.matrixRevision = 999
    await publishProject(pm, draft, false, version)
    const saved = inspect()
    expect(saved.projects[0]!.matrixRevision).toBe(1)
    expect(saved.projects[0]!.boq).toStrictEqual(original.projects[0]!.boq)
    expect(saved.tasks.map((t) => t.id)).toStrictEqual(original.tasks.map((t) => t.id))
    expect(saved.tasks.filter((t, i) => t.volume.value !== original.tasks[i]!.volume.value)).toMatchObject([
      { location: { unitId: '4A' }, volume: area(31.5) },
    ])
    const snapshot = await createSnapshot(admin, ['projects'])
    expect(snapshot).toMatchObject({ version: 1, setupVersion: 8 })
    const upload = await importSnapshot(admin, await exportSnapshot(admin, snapshot))
    const next = openSetup(pm)
    next.draft.unitTypes[0]!.spaces[0]!.name = 'اتاق مهمان'
    await publishProject(pm, next.draft, false, next.version)
    const edited = inspect().projects[0]!
    expect(edited.matrixRevision).toBe(2)
    expect(edited.selectionHash).toBe(selectionHash(edited))
    await restoreSnapshot(admin, upload, ['projects'])
    expect(inspect().projects).toStrictEqual(saved.projects)
    expect(inspect().tasks).toStrictEqual(saved.tasks)
  })

  it('accepts legacy project snapshots and rejects malformed, duplicate or orphaned overrides atomically', async () => {
    const snapshot = await createSnapshot(admin, ['projects'])
    const expected = inspect()
    const project = snapshot.data.projects![0]!
    const override = { ...target, quantity: area(7) }
    for (const overrides of [
      [override, override],
      [{ ...override, quantity: area(-1) }],
      [{ ...override, unitId: 'missing' }],
      [{ ...override, quantity: { value: 7, unit: 'عدد' } }],
    ]) {
      project.boqOverrides = overrides
      await expect(restoreSnapshot(admin, snapshot, ['projects'])).rejects.toThrow()
      expect(inspect()).toStrictEqual(expected)
    }
    snapshot.setupVersion = 7
    stripMatrix(project, snapshot.data.tasks!)
    await restoreSnapshot(admin, snapshot, ['projects'])
    expect(inspect()).toStrictEqual(expected)
  })
})

describe('BOQ dry run and publication conflicts', () => {
  it.each([false, true])('rejects stale setup versions during preview (create=%s)', (create) => {
    const { draft, version } = openSetup(pm, create)
    expect(() => validateBoqPreview(pm, draft, version)).not.toThrow()
    transaction((db) => {
      db.wbs[0]!.name = 'تغییر فصل'
    })
    const before = inspect()
    expect(() => validateBoqPreview(pm, draft, version)).toThrow(
      expect.objectContaining({ status: 409, code: 'STALE_SETUP' }),
    )
    expect(inspect()).toStrictEqual(before)
  })

  it.each(['baseline', 'report', 'warehouse'])('protects an activity linked only by %s', async (source) => {
    const task = transaction((db) => {
      db.rates = []
      const task = db.tasks.find((t) => t.location.unitId === '4A' && t.wbsItemId === 'tile')!
      if (source === 'report')
        db.reports[0]!.taskLogs.push({
          ...db.reports[0]!.taskLogs[0]!,
          id: 'linked',
          taskId: task.id,
          location: task.location,
        })
      if (source === 'warehouse')
        db.transactions.push({
          ...db.transactions.find((t) => t.type === 'OUT')!,
          id: 'linked',
          taskId: task.id,
          floorId: 'f4',
          unitId: '4A',
        })
      return task
    })
    if (source === 'baseline') publishSchedule(control, openGantt(control).version)
    const before = inspect()
    const { draft, version, context } = openSetup(pm)
    expect(context.protectedIds).toContain(task.id)
    draft.boqOverrides = [{ ...target, quantity: area(0) }]
    const failure = { status: 409, code: 'PROTECTED_ACTIVITY', message: expect.stringMatching(/سوابق/) }
    expect(() => buildSchedule(draft, context)).toThrow(expect.objectContaining(failure))
    await expect(publishProject(pm, draft, false, version)).rejects.toMatchObject(failure)
    draft.boqOverrides = []
    const space = draft.unitTypes[0]!.spaces[0]!
    space.wbsItemIds = space.wbsItemIds.filter((id) => id !== 'tile')
    await expect(publishProject(pm, draft, false, version)).rejects.toMatchObject(failure)
    draft.unitTypes[0]!.spaces = []
    await expect(publishProject(pm, draft, false, version)).rejects.toMatchObject({
      status: 409,
      code: 'PROTECTED_SPACE',
    })
    expect(inspect()).toStrictEqual(before)
  })

  it('protects the space and the precise unit used by a worker log without a scheduled task', async () => {
    transaction((db) => {
      db.rates = []
      const project = db.projects[0]!
      project.unitTypes[0]!.spaces.push({ id: 'room', name: 'انباری', number: 1, wbsItemIds: [] })
      normalizeMatrix(project)
      db.reports[0]!.workerActivities[0]!.location = { floorId: 'f4', unitId: '4A', spaceId: 'room' }
    })
    const { draft, version, context } = openSetup(pm)
    expect(context.protectedSpaceIds).toContain(JSON.stringify(['A', 'room']))
    const failure = { status: 409, code: 'PROTECTED_SPACE' }
    const room = draft.unitTypes[0]!.spaces.pop()!
    await expect(publishProject(pm, draft, false, version)).rejects.toMatchObject(failure)
    draft.unitTypes[0]!.spaces.push(room)
    draft.floorGroups[0]!.floors.pop()
    await expect(publishProject(pm, draft, false, version)).rejects.toMatchObject(failure)
  })
})
