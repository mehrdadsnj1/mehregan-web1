import { beforeEach, it, expect, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { createMehreganApp } from '../src/app'
import { inspect, read, resetDemoData, transaction } from '../src/services/mockDb'
import { allowed, normalizeRole, permissionCatalog } from '../src/services/permissions'
import { createRole, saveRole, updateAssignments } from '../src/services/access'
import { createSnapshot, restoreSnapshot } from '../src/services/backup'
import { projectId } from '../src/services/planning'
import { deleteWbsItem, saveWbsItem, importWbs, previewWbsImport } from '../src/services/wbs'
import { exportWbs, parseWbs } from '../src/services/wbsExcel'
import { warehouseAlerts } from '../src/services/warehouse'
import { calculateDuration, expandProject, resourceForVolume } from '../src/engines/scheduler'
import { isActivity, validateLibrary } from '../src/engines/wbsRules'
import type { Actor } from '../src/types/rbac'
import type { WbsActivity, WbsChapter, WbsLibrary, MasterWbsDependency } from '../src/types/wbs'

const admin: Actor = { userId: 'systemAdmin', role: 'systemAdmin', projectId }
const pm: Actor = { userId: 'projectManager', role: 'projectManager', projectId }
const editor: Actor = { userId: 'projectControlManager', role: 'projectControlManager', projectId }
const chapter: WbsChapter = {
  id: 'test-chapter',
  parentId: null,
  kind: 'group',
  name: 'آزمایش',
  code: '99',
  discipline: 'سازه',
}
const activity: WbsActivity = {
  id: 'test',
  parentId: chapter.id,
  kind: 'activity',
  name: 'بتن‌ریزی',
  unit: 'مترمکعب',
  specialty: 'بتن‌ریز',
  code: '99.1',
  spaceTypes: ['کل واحد', 'مشاعات'],
  productivity: { baseCrew: [{ trade: 'بتن‌ریز', count: 2 }], averageDailyRate: 25, minimumDailyRate: 20 },
  prerequisites: [{ kind: 'labor', trade: 'بتن‌ریز', leadTimeDays: 12, notify: 'projectManager' }],
}
const link = (predecessorId: string, successorId: string): MasterWbsDependency => ({
  predecessorId,
  successorId,
  type: 'SS',
  lagDays: 2,
})
const library = (): WbsLibrary => {
  const { wbs, links } = inspect()
  return { wbs, links }
}
const wall = () =>
  library()
    .wbs.filter(isActivity)
    .find((a) => a.id === 'wall')!
async function grant(actions = ['read', 'create', 'update', 'delete']) {
  const role = await createRole(admin, 'آزمون ساختار شکست')
  await saveRole(admin, { ...role, permissionIds: actions.map((s) => 'wbs.' + s) })
  await updateAssignments(admin, pm.userId, projectId, [pm.role, role.id])
  return { ...pm, role: role.id }
}
beforeEach(resetDemoData)

it('persists chapters, activities, chips, both ends of a relation and the Vue Query cache across edits', async () => {
  const actor = await grant()
  const { router, cache } = createMehreganApp(createMemoryHistory())
  await router.push('/wbs')
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    setItem: (k: string, v: string) => storage.set(k, v),
    getItem: (k: string) => storage.get(k),
  })
  try {
    await saveWbsItem(actor, chapter)
    await saveWbsItem(actor, activity, [link('wall', 'test'), link('test', 'tile')])
    const next = { ...activity, name: 'بتن‌ریزی ستون' }
    await saveWbsItem(actor, next)
    expect(cache.getQueryData(['mehregan', 'wbs'])).toEqual(await read('wbs'))
    expect(cache.getQueryData(['mehregan', 'links'])).toEqual(await read('links'))
    vi.resetModules()
    const reopened = await import('../src/services/mockDb')
    expect((await reopened.read('wbs')).find((i) => i.id === 'test')).toMatchObject({
      name: next.name,
      spaceTypes: activity.spaceTypes,
      prerequisites: expect.arrayContaining([{ kind: 'activity', predecessorId: 'wall', leadTimeDays: 0 }]),
    })
    expect(await reopened.read('links')).toContainEqual(link('test', 'tile'))
    await expect(deleteWbsItem(actor, chapter.id)).rejects.toThrow(/فصل/)
    await deleteWbsItem(actor, activity.id)
    await deleteWbsItem(actor, chapter.id)
    expect((await read('links')).some((l) => l.predecessorId === 'test' || l.successorId === 'test')).toBe(
      false,
    )
    expect((await read('wbs')).filter(isActivity).flatMap((i) => i.prerequisites)).not.toContainEqual(
      expect.objectContaining({ predecessorId: 'test' }),
    )
    expect(await read('wbs')).not.toContainEqual(chapter)
  } finally {
    vi.unstubAllGlobals()
    cache.clear()
  }
})

it('preserves granular permissions and recognizes legacy write without adding an RBAC column', async () => {
  const before = library()
  await expect(saveWbsItem(pm, wall())).rejects.toThrow(/مجوز/)
  await expect(saveWbsItem(editor, chapter)).rejects.toThrow(/مجوز/)
  await expect(deleteWbsItem(editor, 'wall')).rejects.toThrow(/مجوز/)
  await expect(saveWbsItem({ ...pm, role: editor.role }, wall())).rejects.toThrow(/مجوز/)
  await expect(importWbs(pm, before, before)).rejects.toThrow(/مجوز/)
  const legacy = normalizeRole({ ...inspect().roles[1]!, permissionIds: ['wbs.read', 'wbs.write'] })
  expect(legacy.permissionIds).toEqual(['wbs.read', 'wbs.create', 'wbs.update'])
  expect(allowed(legacy, [], 'wbs.write')).toBe(true)
  expect(allowed(legacy, ['wbs'], 'wbs.write')).toBe(false)
  expect(permissionCatalog().some((p) => p.id === 'wbs.write')).toBe(false)
  transaction((db) => db.disabledModules.push('wbs'))
  await expect(saveWbsItem(editor, wall())).rejects.toThrow(/مجوز/)
  expect(library()).toEqual(before)
})

it('rejects indirect predecessor and successor cycles across FS/SS links atomically', async () => {
  const before = library()
  const cycle = link('tile', 'wall')
  await expect(saveWbsItem(editor, wall(), [before.links[0]!, cycle])).rejects.toThrow(/دوری/)
  const tile = before.wbs.filter(isActivity).find((i) => i.id === 'tile')!
  await expect(saveWbsItem(editor, tile, [before.links.at(-1)!, cycle])).rejects.toThrow(/دوری/)
  await expect(saveWbsItem(editor, wall(), [link('wall', 'wall')])).rejects.toThrow(/خودش/)
  await expect(saveWbsItem(editor, wall(), [link('wall', 'x')])).rejects.toThrow(/معتبر/)
  await expect(saveWbsItem(editor, wall(), [before.links[0]!, link('wall', 'plaster')])).rejects.toThrow(
    /تکراری/,
  )
  await expect(saveWbsItem(editor, wall(), [{ ...link('wall', 'tile'), lagDays: 1.5 }])).rejects.toThrow(
    /تأخیر/,
  )
  expect(library()).toEqual(before)
})

it('protects BOQ references, chapter structure and normalized unique codes', async () => {
  const actor = await grant()
  await expect(deleteWbsItem(actor, 'wall')).rejects.toThrow(/پروژه/)
  await expect(saveWbsItem(actor, { ...wall(), unit: 'تن' })).rejects.toThrow(/متره/)
  await expect(saveWbsItem(actor, { ...wall(), parentId: 'tile' })).rejects.toThrow(/فصل/)
  await expect(saveWbsItem(actor, { ...chapter, code: '۱.۱' })).rejects.toThrow(/تکراری/)
  await expect(saveWbsItem(actor, { ...chapter, name: '  ' })).rejects.toThrow(/الزامی/)
})

it.each([
  [0, 1],
  [25, 26],
  [25, -1],
  [NaN, 5],
  [Infinity, 1],
])('rejects invalid average %d and minimum %d', async (avg, min) => {
  const item = wall()
  Object.assign(item.productivity, { averageDailyRate: avg, minimumDailyRate: min })
  await expect(saveWbsItem(editor, item)).rejects.toThrow(/راندمان/)
})

it('validates crew counts, material rates, warehouse units and lead times for each resource', async () => {
  const item = wall()
  item.productivity.baseCrew[0]!.count = 1.5
  await expect(saveWbsItem(editor, item)).rejects.toThrow(/اکیپ/)
  for (const kind of ['material', 'labor', 'tool']) {
    for (const lead of [-1, 1.5, NaN]) {
      const row = wall()
      row.prerequisites.find((r) => r.kind === kind)!.leadTimeDays = lead
      await expect(saveWbsItem(editor, row)).rejects.toThrow(/هشدار/)
    }
  }
  const row = wall()
  const rule = row.prerequisites.find((r) => r.kind === 'material')!
  if (rule.kind !== 'material') throw new Error()
  rule.quantity.value = 0
  await expect(saveWbsItem(editor, row)).rejects.toThrow(/مصرف/)
  rule.quantity.unit = 'تن'
  await expect(saveWbsItem(editor, row)).rejects.toThrow(/انبار/)
})

it('calculates durations, scales per-unit consumption once and routes lead-time alerts', async () => {
  const { wbs, links, projects } = inspect()
  expect(calculateDuration(500, wall().productivity.averageDailyRate, 1)).toBe(20)
  const tasks = expandProject(projects[0]!, wbs, links).tasks
  expect(
    tasks.find((t) => t.wbsItemId === 'wall' && t.location.unitId === '1B')!.requiredMaterials[0]!.quantity
      .value,
  ).toBe(24 * 12)
  const material = wall().prerequisites.find((r) => r.kind === 'material')!
  const scaled = resourceForVolume(material, 25)
  expect(resourceForVolume(scaled, 25)).toEqual(scaled)
  const alerts = await warehouseAlerts()
  expect(alerts.projectManager.some((a) => a.kind === 'labor' && a.notify === 'projectManager')).toBe(true)
  expect(alerts.warehouseKeeper.some((a) => a.kind === 'tool' && a.notify === 'warehouseKeeper')).toBe(true)
  expect(alerts.shortages.some((a) => a.kind === 'material' && a.itemId === 'ceramic')).toBe(true)
})

it('round trips a real four-sheet XLSX with Persian labels, SS, FF, decimals and all resources', async () => {
  const source = library()
  source.links[0]!.type = 'SS'
  source.links[1]!.type = 'FF'
  source.links[1]!.lagDays = -1
  const buffer = await exportWbs(source)
  expect([...new Uint8Array(buffer).slice(0, 2)]).toEqual([80, 75])
  const parsed = await parseWbs(buffer, await read('items'))
  expect(parsed).toStrictEqual(source)
  const target = parsed.wbs.filter(isActivity)[0]!
  target.productivity.averageDailyRate = 31.5
  expect(previewWbsImport(editor, parsed)).toMatchObject({
    created: 0,
    updated: 1,
    deleted: 0,
    changedLinks: true,
  })
  await importWbs(editor, parsed, library())
  expect(library()).toEqual(parsed)
})

it('rejects corrupt files, missing sheets, invalid rates, formulas and cyclic spreadsheets without partial writes', async () => {
  const before = library(),
    items = await read('items')
  await expect(parseWbs(new ArrayBuffer(6), items)).rejects.toThrow(/اکسل/)
  const { default: ExcelJS } = await import('exceljs')
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await exportWbs(before))
  const cell = book.worksheets[0]!.getCell('J4')
  cell.value = { formula: '1+1' }
  await expect(parseWbs(await book.xlsx.writeBuffer(), items)).rejects.toThrow(/ردیف ۴/)
  cell.value = 0
  await expect(parseWbs(await book.xlsx.writeBuffer(), items)).rejects.toThrow(/راندمان/)
  cell.value = 25
  book.removeWorksheet('اکیپ')
  await expect(parseWbs(await book.xlsx.writeBuffer(), items)).rejects.toThrow(/اکیپ/)
  const cycle = { ...before, links: [...before.links, link('tile', 'wall')] }
  await expect(parseWbs(await exportWbs(cycle), items)).rejects.toThrow(/دوری/)
  await expect(importWbs(editor, cycle, before)).rejects.toThrow(/دوری/)
  expect(library()).toEqual(before)
})

it('rechecks import permissions, deletions and concurrent changes at commit', async () => {
  const actor = await grant(),
    before = library()
  await saveWbsItem(actor, chapter)
  const current = library()
  await expect(importWbs(editor, before, current)).rejects.toThrow(/مجوز/)
  await expect(importWbs(actor, before, before)).rejects.toThrow(/دوباره/)
  expect(library()).toEqual(current)
  await importWbs(actor, before, current)
  expect(library()).toEqual(before)
  expect(() =>
    validateLibrary({ ...before, wbs: [...before.wbs, chapter, chapter] }, inspect().items),
  ).toThrow(/تکراری/)
})

it('restores legacy backups without interpreting a whole-task material total as a per-unit rate', async () => {
  const snapshot = await createSnapshot(admin, ['wbs'])
  const old = JSON.parse(
    JSON.stringify(snapshot, (key, value) =>
      ['specialty', 'spaceTypes', 'discipline', 'perUnit'].includes(key) ? undefined : value,
    ),
  )
  await restoreSnapshot(admin, old, ['wbs'])
  const item = wall()
  expect(item.specialty).toBe('بنا')
  expect(item.spaceTypes).toEqual(['پذیرایی', 'مشاعات'])
  expect(library().wbs[0]).toMatchObject({ discipline: 'سفت‌کاری' })
  const total = item.prerequisites.find((r) => r.kind === 'material')!
  expect(resourceForVolume(total, 10)).toEqual(total)
  const restored = await parseWbs(await exportWbs(library()), await read('items'))
  expect(restored).toEqual(library())
})

it('allows creation without edit rights and prevents permission changes between import preview and save', async () => {
  const actor = await grant(['read', 'create'])
  const original = library()
  const extended = { wbs: [...original.wbs, chapter], links: original.links }
  expect(previewWbsImport(actor, extended)).toMatchObject({ created: 1, deleted: 0, updated: 0 })
  const role = inspect().roles.find((r) => r.id === actor.role)!
  await saveRole(admin, { ...role, permissionIds: ['wbs.read'] })
  await expect(importWbs(actor, extended, original)).rejects.toThrow(/مجوز/)
  expect(library()).toEqual(original)
})

it('applies saved material lead days immediately without changing the historical task snapshot', async () => {
  const task = inspect().tasks.find((t) => t.wbsItemId === 'tile' && t.location.unitId === '3A')!
  const item = library()
    .wbs.filter(isActivity)
    .find((a) => a.id === 'tile')!
  const rule = item.prerequisites.find((r) => r.kind === 'material' && r.itemId === 'ceramic')!
  rule.leadTimeDays = 14
  await saveWbsItem(editor, item)
  expect(
    (await warehouseAlerts()).warehouseKeeper.some((r) => r.taskId === task.id && r.itemId === 'ceramic'),
  ).toBe(false)
  expect(inspect().tasks.find((t) => t.id === task.id)).toEqual(task)
})
