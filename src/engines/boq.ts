import { Decimal } from 'decimal.js'
import type { BoqLine, Project, UnitSpace, UnitType } from '../types/project'
import type { MasterWbsItem, WbsActivity } from '../types/wbs'
import { fa } from '../utils/persian'
import { spaceType, uid, type SetupProject } from './projectWizard'
import { isActivity } from './wbsRules'

export const spaceLabel = (space: UnitSpace) => space.name + ' ' + fa(space.number)
export const lineKey = (line: Omit<BoqLine, 'quantity'>) =>
  JSON.stringify([line.unitTypeId, line.spaceId, line.wbsItemId])
export function applicable(unit: UnitType, space: UnitSpace, item: WbsActivity) {
  return item.spaceTypes.includes(spaceType(unit, space))
}
export function selected(unit: UnitType, space: UnitSpace, item: WbsActivity) {
  return applicable(unit, space, item) && space.wbsItemIds.includes(item.id)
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
  const counts = unitCounts(project)
  const totals = new Map<string, Decimal>()
  for (const line of project.boq) {
    const current = totals.get(line.wbsItemId) ?? new Decimal(0)
    totals.set(
      line.wbsItemId,
      current.plus(new Decimal(line.quantity.value).times(counts.get(line.unitTypeId) ?? 0)),
    )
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
  const used = new Set(project.boq.map((line) => line.wbsItemId))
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

export function validateBoq(project: Project, wbs: MasterWbsItem[]) {
  const items = new Map(wbs.filter(isActivity).map((item) => [item.id, item]))
  const counts = unitCounts(project)
  const seen = new Set<string>()
  let active = false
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
    if (counts.get(unit.id)) active = true
  }
  if (!active) throw new Error('برای حداقل یک تیپ موجود در طبقات، مقدار مثبت متره وارد کنید.')
}
