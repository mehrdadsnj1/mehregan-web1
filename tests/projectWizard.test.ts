import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addFloor, anchor, prepareLayout, setCount, validateIdentity } from '../src/engines/projectWizard'
import { copyUnit, mergeBoq, syncCrews, totals, unitCounts } from '../src/engines/boq'
import { calculateCPM, expandProject } from '../src/engines/scheduler'
import { exportBoq, boqTemplate, parseBoq } from '../src/services/boqExcel'
import { readWorkbook, writeWorkbook, type Sheet } from '../src/utils/excel'
import { openSetup, publishProject } from '../src/services/projects'
import { buildSchedule } from '../src/services/schedule'
import { inspect, resetDemoData, transaction } from '../src/services/mockDb'
import { projectId } from '../src/services/planning'
import { createSnapshot, restoreSnapshot, importSnapshot, exportSnapshot } from '../src/services/backup'
import { saveRole } from '../src/services/access'
import type { Actor, RoleKey } from '../src/types/rbac'
import { isActivity } from '../src/engines/wbsRules'

const actor = (role: RoleKey): Actor => ({ role, userId: role, projectId })
const pm = actor('projectManager'),
  admin = actor('systemAdmin')
beforeEach(resetDemoData)

function fresh() {
  const session = openSetup(pm, true)
  const { draft: p, context } = session
  p.name = 'آفتاب'
  p.code = 'AF-01'
  p.startDate = '1405/1/1'
  p.execution.crewContinuity = false
  const type = p.unitTypes[0]!
  const group = p.floorGroups[0]!
  const line = {
    unitTypeId: type.id,
    spaceId: type.spaces[1]!.id,
    wbsItemId: 'wall',
    quantity: { unit: 'مترمربع', value: 50 },
  }
  p.boq.push(line)
  syncCrews(p, context.wbs)
  const expand = () => expandProject(p, context.wbs, context.links)
  return { ...session, p, type, group, line, expand, duration: () => calculateCPM(expand()).durationDays }
}

describe('project layout and dates', () => {
  it('restores linked unit IDs and order when a draft count is reduced and corrected', () => {
    const { draft, savedUnits, context } = openSetup(pm)
    const group = draft.floorGroups[0]!,
      type = draft.unitTypes[0]!
    setCount(group, type, 0, savedUnits)
    setCount(group, type, 1, savedUnits)
    expect(buildSchedule(draft, context).tasks).toStrictEqual(context.tasks)
  })
  it('retains explicit IDs, honors implicit units and scales shared BOQ by actual counts', () => {
    const { p, group, type } = fresh()
    const first = group.floors[0]!.units[0]!.id
    addFloor(p, group)
    setCount(group, type, 2)
    const copy = copyUnit(p, type)
    copy.name = 'تیپ B'
    p.unitTypes.push(copy)
    group.unitsPerFloor.push({ unitTypeId: copy.id, count: 0 })
    setCount(group, copy, 1)
    expect(copy.copiedFromId).toBe(type.id)
    expect(p.boq[1]!.spaceId).toBe(copy.spaces[1]!.id)
    p.boq[1]!.quantity.value = 0.1
    expect(totals(p).get('wall')!.toNumber()).toBe(200.2)
    group.floors[1]!.units = []
    expect(unitCounts(p).get(copy.id)).toBe(2)
    prepareLayout(p)
    expect(group.floors[0]!.units[0]!.id).toBe(first)
    expect(group.floors[1]!.units[0]!.id).toBe(JSON.stringify([group.floors[1]!.id, type.id, 0]))
    validateIdentity(p)
  })
  it('splits differing explicit floors without overwriting existing units', () => {
    const { p, group } = fresh()
    addFloor(p, group)
    group.floors[1]!.units.push({ ...group.floors[1]!.units[0]!, id: 'retained' })
    prepareLayout(p)
    expect(p.floorGroups.map((g) => g.unitsPerFloor[0]!.count)).toEqual([1, 2])
    expect(p.floorGroups[1]!.floors[0]!.units[1]!.id).toBe('retained')
    setCount(p.floorGroups[0]!, p.unitTypes[0]!, 1.5)
    expect(() => validateIdentity(p)).toThrow(/تعداد/)
  })
  it('validates Jalali input and anchors dates without a timezone shift', () => {
    const date = anchor('۱۴۰۵/۰۱/۰۱')
    expect(date.iso).toBe('2026-03-21')
    expect(date.offset(31)).toBe('1405/2/1')
    expect(() => anchor('1405/12/30')).toThrow(/تاریخ/)
  })
})

describe('Excel BOQ', () => {
  const existing = () => openSetup(pm)
  it('exports actual RTL sheets for applicable activities and imports only populated cells', async () => {
    const {
      draft,
      context: { wbs },
    } = existing()
    expect(boqTemplate(draft, wbs)[2]!.rows.some((row) => row[1] === 'آرماتوربندی پی')).toBe(false)
    draft.unitTypes[2]!.spaces[0]!.wbsItemIds.push('footing')
    const sheets = boqTemplate(draft, wbs)
    const read = await readWorkbook(await exportBoq(draft, wbs))
    expect(sheets).toHaveLength(3)
    const first = sheets[0]!,
      common = sheets[2]!
    const names: string[] = []
    read(first.name, first.headers, (cells) => names.push(cells[1]!))
    expect(names).toContain('دیوارچینی')
    expect(names).not.toContain('آرماتوربندی پی')
    expect(common.rows.some((row) => row[1] === 'آرماتوربندی پی')).toBe(true)
    first.rows[0]![3] = '۱۲٫۵'
    first.rows[1]![3] = 0
    common.rows[0]![3] = 35
    const changes = await parseBoq(await writeWorkbook(sheets), draft, wbs)
    expect(changes.map((c) => c.quantity.value)).toEqual([12.5, 0, 35])
    const merged = mergeBoq(draft.boq, changes)
    expect(merged).toHaveLength(14)
    expect(merged[0]!.quantity.value).toBe(12.5)
    expect(merged).toContainEqual(draft.boq[2])
    expect(draft.boq[0]!.quantity.value).toBe(25)
  })
  it.each([
    [
      'عدد',
      (s: Sheet) => {
        s.rows[0]![3] = 'خطا'
      },
    ],
    [
      'منفی',
      (s: Sheet) => {
        s.rows[0]![3] = -1
      },
    ],
    [
      'واحد',
      (s: Sheet) => {
        s.rows[0]![2] = 'تن'
      },
    ],
    [
      'شناسه',
      (s: Sheet) => {
        s.rows[0]![0] = 'wrong'
      },
    ],
    [
      'تکراری',
      (s: Sheet) => {
        s.rows[1] = s.rows[0]!
      },
    ],
  ] as const)('reports sheet and row for invalid %s cells', async (message, mutate) => {
    const {
      draft,
      context: { wbs },
    } = existing()
    const sheets = boqTemplate(draft, wbs)
    mutate(sheets[0]!)
    await expect(parseBoq(await writeWorkbook(sheets), draft, wbs)).rejects.toThrow(
      new RegExp('برگه .*ردیف [۲۳].*' + message),
    )
  })
  it('rejects stale spaces, wrong columns, inapplicable quantities and corrupt files', async () => {
    const {
      p,
      context: { wbs },
    } = fresh()
    const sheets = boqTemplate(p, wbs)
    const sheet = sheets[0]!
    expect(sheet.rows[0]![3]).toBe('—')
    sheet.rows[0]![3] = 5
    await expect(parseBoq(await writeWorkbook(sheets), p, wbs)).rejects.toThrow(/قابل انتخاب نیست/)
    sheet.headers = ['کد']
    await expect(parseBoq(await writeWorkbook(sheets), p, wbs)).rejects.toThrow(/ستون/)
    const data = await exportBoq(p, wbs)
    p.unitTypes[0]!.spaces[1]!.id = 'stale'
    await expect(parseBoq(data, p, wbs)).rejects.toThrow(/شناسه/)
    await expect(parseBoq(new ArrayBuffer(8), p, wbs)).rejects.toThrow(/اکسل/)
  })
})

describe('wizard network', () => {
  it('combines serial units, parallel floors, serial groups and overlap', () => {
    const { p, type, group, duration } = fresh()
    setCount(group, type, 2)
    addFloor(p, group)
    expect(duration()).toBe(2)
    group.unitMode = 'serial'
    expect(duration()).toBe(4)
    group.floorMode = 'serial'
    expect(duration()).toBe(8)
    group.overlapDays = 1
    expect(duration()).toBe(7)
    addFloor(p)
    expect(duration()).toBe(8)
  })
  it('links identical specialties across floors and units even when base trades differ', () => {
    const { p, group, type, context, duration, expand, line } = fresh()
    const other = copyUnit(p, type)
    p.unitTypes.push(other)
    group.unitsPerFloor.push({ unitTypeId: other.id, count: 0 })
    setCount(group, other, 1)
    addFloor(p, group)
    const alternate = context.wbs.filter(isActivity).find((a) => a.id === 'plaster')!
    alternate.specialty = 'بنا'
    alternate.productivity.averageDailyRate = 25
    p.boq[1]!.wbsItemId = alternate.id
    expect(line.quantity.value).toBe(50)
    expect(duration()).toBe(2)
    p.execution.crewContinuity = true
    expect(expand().dependencies.filter((d) => d.source === 'crewContinuity')).toHaveLength(3)
    expect(duration()).toBe(8)
    p.execution.specialties[0]!.crews = 2
    expect(duration()).toBe(4)
  })
  it('limits concurrent crews across tasks and rejects an impossible assignment', () => {
    const { p, group, type, duration, expand } = fresh()
    setCount(group, type, 5)
    p.execution.maxCrews = 2
    expect(duration()).toBe(6)
    expect(expand().dependencies.some((d) => d.source === 'capacity')).toBe(true)
    p.execution.specialties[0]!.crews = 3
    expect(expand).toThrow()
  })
})

describe('publication, protection and access', () => {
  it('commits the preview, creator membership and schedule together without touching the old project', async () => {
    const { p, context, version } = fresh()
    const before = inspect()
    const preview = buildSchedule(p, context)
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { setItem })
    try {
      await publishProject(pm, p, true, version)
      expect(setItem).toHaveBeenCalledTimes(1)
      const db = inspect()
      expect(db.projects[1]).toMatchObject({ code: p.code, startISO: '2026-03-21', execution: p.execution })
      expect(db.members).toContainEqual({ userId: pm.userId, roleIds: [pm.role], projectId: p.id })
      expect(db.tasks).toEqual([...before.tasks, ...preview.tasks])
      expect(db.schedule).toEqual([...before.schedule, ...preview.schedule])
      expect(preview.finish).toBe('1405/1/2')
      expect(preview.milestones[0]!.date).toBe(preview.finish)
      expect(db.projects[0]).toStrictEqual(before.projects[0])
      expect(db.reports).toEqual(before.reports)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('retains manual tasks, dependencies, progress and contractor assignments during edits', async () => {
    transaction((db) => {
      const { wbsItemId, source, ...base } = db.tasks[0]!
      db.tasks.push({ ...base, source: 'manual', id: 'manual', name: 'بازرسی', dailyRate: 1 })
      db.dependencies.push({
        predecessorTaskId: base.id,
        successorTaskId: 'manual',
        source: 'manual',
        type: 'FS',
        lagDays: 1,
      })
    })
    const before = inspect()
    const { draft, version } = openSetup(pm)
    draft.name = 'ویرایش'
    await publishProject(pm, draft, false, version)
    const after = inspect()
    expect(after.projects).toHaveLength(1)
    expect(after.tasks).toStrictEqual(before.tasks)
    expect(after.schedule).toHaveLength(61)
    expect(after.dependencies).toContainEqual(before.dependencies.at(-1))
    expect(after.rates).toEqual(before.rates)
  })
  it('blocks loss of referenced tasks, stale edits and invalid BOQ', async () => {
    const { draft, version } = openSetup(pm)
    const before = inspect()
    const old = draft.boq.shift()!
    await expect(publishProject(pm, draft, false, version)).rejects.toThrow(/سوابق/)
    draft.boq.unshift({ ...old, quantity: { ...old.quantity, unit: 'عدد' } })
    await expect(publishProject(pm, draft, false, version)).rejects.toThrow(/سازگار/)
    expect(inspect()).toStrictEqual(before)
    transaction((db) => {
      db.wbs[0]!.name = 'نسخه جدید'
    })
    await expect(publishProject(pm, draft, false, version)).rejects.toThrow(/تغییر کرده/)
  })
  it('rolls back all domains after storage exhaustion', async () => {
    const { p, version } = fresh()
    const before = inspect()
    vi.stubGlobal('localStorage', {
      setItem() {
        throw new DOMException('Full', 'QuotaExceededError')
      },
    })
    try {
      await expect(publishProject(pm, p, true, version)).rejects.toThrow(/ذخیره/)
      expect(inspect()).toStrictEqual(before)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('checks create, update and membership independently, and allows read-only inspection', async () => {
    for (const role of ['systemAdmin', 'projectControlManager', 'projectManager'] as const) {
      expect(openSetup(actor(role), true).create).toBe(true)
      expect(inspect().roles.find((r) => r.id === role)!.permissionIds).toContain('projects.update')
    }
    const reader = actor('technicalOffice')
    const { draft, version } = openSetup(reader)
    await expect(publishProject(reader, draft, false, version)).rejects.toThrow(/مجوز/)
    const { p, version: createVersion } = fresh()
    for (const who of [
      reader,
      actor('warehouseKeeper'),
      actor('siteSupervisor'),
      { ...pm, userId: admin.userId },
    ])
      await expect(publishProject(who, p, true, createVersion)).rejects.toThrow(/مجوز/)
    const role = inspect().roles.find((r) => r.id === pm.role)!
    await saveRole(admin, { ...role, permissionIds: ['projects.read', 'projects.create'] })
    await expect(publishProject(pm, draft, false, version)).rejects.toThrow(/مجوز/)
    await publishProject(pm, p, true, createVersion)
  })
  it('backs up and restores extended fields and accepts old project snapshots', async () => {
    const { p, version } = fresh()
    p.description = 'شرح'
    p.unitTypes[0]!.area = 135.2
    await publishProject(pm, p, true, version)
    const snapshot = await createSnapshot(admin, ['projects'])
    const uploaded = await importSnapshot(admin, await exportSnapshot(admin, snapshot))
    const original = inspect().projects
    transaction((db) => {
      db.projects[1]!.description = 'تغییر'
    })
    await restoreSnapshot(admin, uploaded, ['projects'])
    expect(inspect().projects).toStrictEqual(original)
    const old = uploaded.data.projects![0]!
    delete old.code
    delete old.execution
    delete old.startISO
    await restoreSnapshot(admin, uploaded, ['projects'])
    expect(inspect().projects[0]!.execution?.crewContinuity).toBe(true)
    expect(inspect().projects[0]!.startISO).toBeTruthy()
  })
  it('migrates old role grants once and retains later revocations', async () => {
    const old = inspect()
    for (const role of old.roles)
      role.permissionIds = role.permissionIds.filter((p) => !p.startsWith('projects.'))
    let data = JSON.stringify({ ...old, setupVersion: undefined })
    vi.stubGlobal('localStorage', {
      getItem: () => data,
      setItem: (_: string, value: string) => {
        data = value
      },
    })
    try {
      vi.resetModules()
      const db = await import('../src/services/mockDb')
      const roles = db.inspect().roles
      expect(roles.filter((r) => r.permissionIds.includes('projects.create')).map((r) => r.id)).toEqual([
        'systemAdmin',
        'projectManager',
        'projectControlManager',
      ])
      db.transaction((d) => {
        d.roles[1]!.permissionIds = []
      })
      vi.resetModules()
      expect((await import('../src/services/mockDb')).inspect().roles[1]!.permissionIds).toEqual([])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
