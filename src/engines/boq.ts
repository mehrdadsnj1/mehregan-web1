import { Decimal } from 'decimal.js'
import type { BoqLine, Project, UnitSpace, UnitType } from '../types/project'
import type { MasterWbsItem, WbsActivity } from '../types/wbs'
import { expandBoq, retainOverrides } from './boqExpansion'
import { spaceType, uid, type SetupProject } from './projectWizard'
import { isActivity } from './wbsRules'

export { spaceLabel } from './boqExpansion'
export const lineKey = (line: Omit<BoqLine, 'quantity'>) =>
  JSON.stringify([line.unitTypeId, line.spaceId, line.wbsItemId])
export function applicable(unit: UnitType, space: UnitSpace, item: WbsActivity) {
  return item.spaceTypes.includes(spaceType(unit, space))
}
export function selected(unit: UnitType, space: UnitSpace, item: WbsActivity) {
  return unit.spaces.some((s) => s.id === space.id) && space.wbsItemIds.includes(item.id)
}

export function unitCounts(project: Project) {
  const counts = new Map<string, number>()
  for (const group of project.floorGroups)
    for (const floor of group.floors)
      for (const unit of floor.units.length ? floor.units : group.unitsPerFloor)
        counts.set(unit.unitTypeId, (counts.get(unit.unitTypeId) ?? 0) + ('count' in unit ? unit.count : 1))
  return counts
}

export function totals(project: Project) {
  const totals = new Map<string, Decimal>()
  for (const line of expandBoq(project)) {
    const current = totals.get(line.wbsItemId) ?? new Decimal(0)
    totals.set(line.wbsItemId, current.plus(line.quantity.value))
  }
  return totals
}

export function mergeBoq(existing: BoqLine[], changes: BoqLine[]) {
  const next = new Map(existing.map((line) => [lineKey(line), line]))
  for (const line of changes) {
    if (line.quantity.value === 0) next.delete(lineKey(line))
    else next.set(lineKey(line), line)
  }
  return [...next.values()]
}

export function applyBoqChanges<T extends Project>(project: T, changes: BoqLine[]) {
  const next = { ...project, boq: mergeBoq(project.boq, changes) }
  return { ...next, boqOverrides: retainOverrides(next) }
}

export function copyUnit(project: Project, source: UnitType) {
  const unit: UnitType = {
    ...source,
    id: uid(),
    copiedFromId: source.id,
    name: source.name + ' (کپی)',
    spaces: source.spaces.map((space) => ({ ...space, id: uid(), wbsItemIds: [...space.wbsItemIds] })),
  }
  const keys = new Map(source.spaces.map((s, i) => [s.id, unit.spaces[i]!.id]))
  for (const line of project.boq.filter((l) => l.unitTypeId === source.id))
    project.boq.push({
      ...line,
      unitTypeId: unit.id,
      spaceId: keys.get(line.spaceId)!,
      quantity: { ...line.quantity },
    })
  return unit
}

export function syncCrews(project: SetupProject, wbs: MasterWbsItem[]) {
  const used = new Set(
    expandBoq(project)
      .filter((l) => l.quantity.value > 0)
      .map((l) => l.wbsItemId),
  )
  const specialties = new Set(
    wbs
      .filter(isActivity)
      .filter((item) => used.has(item.id))
      .map((item) => item.specialty),
  )
  const current = project.execution.specialties
  project.execution.specialties = [...specialties].map(
    (specialty) =>
      current.find((s) => s.specialty === specialty) ?? {
        specialty,
        crews: 1,
        maxCrews: project.execution.maxCrews,
      },
  )
}

export function validateBoq(project: Project, wbs: MasterWbsItem[], requireActive = true) {
  const items = new Map(wbs.filter(isActivity).map((item) => [item.id, item]))
  const seen = new Set<string>()
  for (const type of project.unitTypes)
    for (const space of type.spaces)
      if (
        new Set(space.wbsItemIds).size !== space.wbsItemIds.length ||
        space.wbsItemIds.some((id) => !items.has(id))
      )
        throw new Error('فعالیت تکراری یا نامعتبر در فضای «' + space.name + '» وجود دارد.')
  for (const line of project.boq) {
    const unit = project.unitTypes.find((t) => t.id === line.unitTypeId)
    const space = unit?.spaces.find((s) => s.id === line.spaceId)
    const item = items.get(line.wbsItemId)
    if (!unit || !space || !item || !selected(unit, space, item) || line.quantity.unit !== item.unit)
      throw new Error('فعالیت یا واحد متره با فضای انتخابی سازگار نیست. ' + (item?.name ?? line.wbsItemId))
    if (seen.has(lineKey(line))) throw new Error('ردیف تکراری در متره وجود دارد.')
    seen.add(lineKey(line))
    if (!Number.isFinite(line.quantity.value) || line.quantity.value <= 0)
      throw new Error('مقدار «' + item.name + '» در ' + unit.name + ' معتبر نیست.')
  }
  const rows = expandBoq(project, true)
  if (requireActive && !rows.some((l) => l.quantity.value > 0))
    throw new Error('برای حداقل یک تیپ موجود در طبقات، مقدار مثبت متره وارد کنید.')
}
