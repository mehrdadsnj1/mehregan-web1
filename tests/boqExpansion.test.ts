import { beforeEach, describe, expect, it } from 'vitest'
import { applyBoqChanges, totals, validateBoq } from '../src/engines/boq'
import {
  expandBoq,
  executionKey,
  selectionHash,
  updateOverrides,
  withMatrix,
} from '../src/engines/boqExpansion'
import { addFloor, setCount } from '../src/engines/projectWizard'
import { buildSchedule } from '../src/services/schedule'
import { inspect, resetDemoData } from '../src/services/mockDb'
import { area, projectId } from '../src/services/planning'
import { openSetup, publishProject, validateBoqPreview } from '../src/services/projects'
import { boqTemplate, parseBoq } from '../src/services/boqExcel'
import { writeWorkbook } from '../src/utils/excel'

const pm = { projectId, role: 'projectManager', userId: 'projectManager' } as const
beforeEach(resetDemoData)

function layout() {
  const { draft, context, version } = openSetup(pm, true)
  draft.name = 'آزمایش'
  draft.code = 'T61'
  const type = draft.unitTypes[0]!
  const group = draft.floorGroups[0]!
  const space = type.spaces[0]!
  // Explicit choices can include activities outside the WBS room suggestions.
  space.name = 'آشپزخانه'
  space.wbsItemIds = ['wall', 'tile']
  type.spaces[1]!.wbsItemIds = []
  const line = { unitTypeId: type.id, spaceId: space.id, wbsItemId: 'wall', quantity: area(25) }
  draft.boq.push(line)
  setCount(group, type, 2)
  addFloor(draft, group)
  return { draft, context, version, type, group, space, line }
}

describe('space-driven BOQ expansion', () => {
  it('calculates independent volumes, duration, materials and IDs on two floors with reused unit IDs', () => {
    const { draft, context, group } = layout()
    group.floors[1]!.units[0]!.id = group.floors[0]!.units[0]!.id
    const base = expandBoq(draft)
    expect(new Set(base.map(executionKey)).size).toBe(4)
    draft.boqOverrides = updateOverrides([], [base[0]!], 51)
    draft.boqOverrides = updateOverrides(draft.boqOverrides, [base[1]!], 0)
    const preview = expandBoq(draft)
    expect(preview.map((r) => r.quantity.value)).toEqual([51, 0, 25, 25])
    expect(totals(draft).get('wall')!.toNumber()).toBe(101)
    const plan = buildSchedule(draft, context)
    expect(plan.tasks.map((t) => t.volume.value)).toEqual([51, 25, 25])
    expect(plan.schedule.map((s) => s.durationDays)).toEqual([3, 1, 1])
    expect(plan.tasks[0]).toMatchObject({
      spaceName: 'آشپزخانه',
      requiredMaterials: [{ itemId: 'block', quantity: { value: 612 } }],
    })
    expect(draft.boq[0]!.quantity.value).toBe(25)
    draft.boqOverrides = updateOverrides(draft.boqOverrides, [base[1]!], undefined)
    expect(draft.boqOverrides).toHaveLength(1)
    expect(buildSchedule(draft, context).tasks).toHaveLength(4)
  })

  it('retains explicit values on reimport, clears matching overrides only on template zero', () => {
    const { draft, line } = layout()
    draft.boq.push({ ...line, wbsItemId: 'tile', quantity: area(10) })
    draft.boqOverrides = updateOverrides([], expandBoq(draft).slice(0, 2), 5)
    const next = applyBoqChanges(draft, [{ ...line, quantity: area(12.5) }])
    expect(totals(next).get('wall')!.toNumber()).toBe(42.5)
    expect(totals(next).get('tile')!.toNumber()).toBe(35)
    const cleared = applyBoqChanges(next, [{ ...line, quantity: area(0) }])
    expect(cleared.boqOverrides.map((o) => o.wbsItemId)).toEqual(['tile'])
    expect(draft.boqOverrides).toHaveLength(2)
    expect(draft.boq[0]!.quantity.value).toBe(25)
  })

  it('rejects invalid overrides on the dry run without persisting or hiding the error', () => {
    const { draft, version, context } = layout()
    const before = inspect()
    draft.boqOverrides = updateOverrides([], [expandBoq(draft)[0]!], -2)
    expect(() => validateBoqPreview(pm, draft, version)).toThrow(/اختصاصی/)
    draft.boqOverrides[0]!.quantity.value = Number.NaN
    expect(() => validateBoq(draft, context.wbs)).toThrow(/اختصاصی/)
    expect(inspect()).toStrictEqual(before)
  })

  it('replays a successful publication only for the same key, actor, draft and precondition', async () => {
    const { draft, version } = layout()
    const write = () => publishProject(pm, draft, true, version, 'command-1')
    expect(await write()).toBe(draft.id)
    const saved = inspect()
    expect(await write()).toBe(draft.id)
    draft.name += ' تغییر'
    await expect(write()).rejects.toMatchObject({ status: 409, code: 'IDEMPOTENCY_CONFLICT' })
    expect(inspect()).toStrictEqual(saved)
  })
})

describe('BOQ workbook identity', () => {
  it('ignores activity order, quantities and floor counts but detects changed space order or selection', async () => {
    const { draft, space, type, group, context } = layout()
    const hash = selectionHash(draft)
    const sheets = boqTemplate(draft, context.wbs)
    const worksheet = sheets[0]!
    expect(worksheet.headers.slice(3, 5)).toEqual(['آشپزخانه', 'پذیرایی'])
    expect(worksheet.rows).toHaveLength(2)
    expect(worksheet.rows[0]!.slice(3, 5)).toEqual(['', '—'])
    worksheet.rows[0]![3] = '۱۲٫۵'
    const bytes = await writeWorkbook(sheets)
    space.wbsItemIds.reverse()
    draft.boq[0]!.quantity.value = 12
    setCount(group, type, 1)
    expect(selectionHash(draft)).toBe(hash)
    expect(await parseBoq(bytes, draft, context.wbs)).toMatchObject([{ quantity: { value: 12.5 } }])
    type.spaces.reverse()
    await expect(parseBoq(bytes, draft, context.wbs)).rejects.toMatchObject({
      status: 409,
      code: 'STALE_BOQ_TEMPLATE',
    })
    type.spaces.reverse()
    space.wbsItemIds.pop()
    await expect(parseBoq(bytes, draft, context.wbs)).rejects.toMatchObject({
      status: 409,
      code: 'STALE_BOQ_TEMPLATE',
    })
  })

  it('rejects missing metadata and obsolete revisions even when visible cells still match', async () => {
    const { draft, context } = layout()
    const sheets = boqTemplate(draft, context.wbs)
    const worksheet = sheets[0]!
    worksheet.rows[0]![3] = 5
    expect(worksheet.workbookMeta?.selectionHash).toBe(withMatrix(draft).selectionHash)
    worksheet.workbookMeta!.matrixRevision = 42
    const error = { status: 409, code: 'STALE_BOQ_TEMPLATE' }
    await expect(parseBoq(await writeWorkbook(sheets), draft, context.wbs)).rejects.toMatchObject(error)
    delete worksheet.workbookMeta
    await expect(parseBoq(await writeWorkbook(sheets), draft, context.wbs)).rejects.toMatchObject(error)
  })
})
