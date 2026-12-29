import type {
  BoqLine,
  BoqOverride,
  Floor,
  FloorGroup,
  Project,
  ProjectTask,
  SpaceActivitySelection,
  UnitSpace,
} from '../types/project'
import { fa } from '../utils/persian'
import { sha256 } from '../utils/sha256'

export function spaceLabel(space: UnitSpace) {
  return fa(space.number > 1 ? space.name + ' ' + space.number : space.name)
}

export function conflict(code: string, message: string) {
  return Object.assign(new Error(message), { status: 409, code })
}

export function selectionHash(project: Project) {
  return sha256(
    JSON.stringify([
      project.id,
      project.unitTypes.map((t) => [
        t.id,
        t.name,
        t.spaces.map((s, i) => [s.id, s.name, s.number, s.sortOrder ?? i, [...s.wbsItemIds].sort()]),
      ]),
    ]),
  )
}

// Revision is relative to the last saved matrix, independent of how many draft edits were made.
export function withMatrix<T extends Project>(project: T) {
  const hash = selectionHash(project)
  const revision = project.matrixRevision ?? 1
  return {
    ...project,
    selectionHash: hash,
    matrixRevision: project.selectionHash && hash !== project.selectionHash ? revision + 1 : revision,
    boqOverrides: project.boqOverrides ?? [],
  }
}

export function normalizeMatrix(project: Project) {
  for (const type of project.unitTypes)
    type.spaces.forEach((s, i) => {
      s.sortOrder ??= i
    })
  Object.assign(project, withMatrix(project))
}

export function floorUnits(floor: Floor, group: FloorGroup) {
  if (floor.units.length) return floor.units
  return group.unitsPerFloor.flatMap(({ unitTypeId, count }) => {
    if (!Number.isSafeInteger(count) || count < 0 || count > 10000) throw new RangeError('Invalid unit count')
    return Array.from({ length: count }, (_, i) => ({
      id: JSON.stringify([floor.id, unitTypeId, i]),
      unitTypeId,
      label: fa(i + 1),
    }))
  })
}

export type ExpandedBoqLine = BoqOverride & {
  unitTypeId: string
  templateValue: number
  overridden: boolean
  floorLabel: string
  unitLabel: string
  spaceName: string
}

export const executionKey = (row: Omit<BoqOverride, 'quantity'>) =>
  JSON.stringify([row.floorId, row.unitId, row.spaceId, row.wbsItemId])

// Keep suppressed rows in the preview so a zero override can be reset.
export function expandBoq(
  project: Pick<Project, 'unitTypes' | 'floorGroups' | 'boq' | 'boqOverrides'>,
  strict = false,
): ExpandedBoqLine[] {
  const byType = new Map<string, BoqLine[]>()
  const spaces = new Map(project.unitTypes.map((t) => [t.id, new Map(t.spaces.map((s) => [s.id, s]))]))
  for (const line of project.boq) {
    const list = byType.get(line.unitTypeId) ?? []
    list.push(line)
    byType.set(line.unitTypeId, list)
  }
  const overrides = new Map((project.boqOverrides ?? []).map((o) => [executionKey(o), o.quantity]))
  if (strict && overrides.size !== (project.boqOverrides?.length ?? 0))
    throw new Error('مقدار اختصاصی تکراری برای یک فعالیت ثبت شده است.')
  const rows: ExpandedBoqLine[] = []
  for (const group of project.floorGroups) {
    for (const floor of group.floors) {
      for (const unit of floorUnits(floor, group)) {
        const unitTypeId = unit.unitTypeId
        for (const line of byType.get(unitTypeId) ?? []) {
          const { spaceId, wbsItemId } = line
          const space = spaces.get(unitTypeId)?.get(spaceId)
          const ids = { floorId: floor.id, unitId: unit.id, spaceId, wbsItemId }
          const key = executionKey(ids)
          const override = overrides.get(key)
          if (
            strict &&
            override &&
            (!Number.isFinite(override.value) ||
              override.value < 0 ||
              override.unit !== line.quantity.unit ||
              !space?.wbsItemIds.includes(wbsItemId))
          )
            throw new Error('مقدار یا واحد اختصاصی با فعالیت انتخابی سازگار نیست.')
          if (override) overrides.delete(key)
          rows.push({
            ...ids,
            unitTypeId,
            templateValue: line.quantity.value,
            overridden: !!override,
            quantity: { ...(override ?? line.quantity) },
            floorLabel: floor.label ?? 'طبقه ' + fa(floor.number),
            unitLabel: unit.label,
            spaceName: space ? spaceLabel(space) : '',
          })
        }
      }
    }
  }
  if (strict && overrides.size) throw new Error('طبقه، واحد یا فعالیت مقدار اختصاصی در متره وجود ندارد.')
  return rows
}

export function updateOverrides(
  overrides: BoqOverride[],
  targets: ExpandedBoqLine[],
  value: number | undefined,
): BoqOverride[] {
  const next = new Map(overrides.map((o) => [executionKey(o), o]))
  for (const row of targets) {
    const key = executionKey(row)
    if (value === undefined) next.delete(key)
    else {
      const { floorId, unitId, spaceId, wbsItemId } = row
      next.set(key, { floorId, unitId, spaceId, wbsItemId, quantity: { unit: row.quantity.unit, value } })
    }
  }
  return [...next.values()]
}

export function retainOverrides(project: Project) {
  if (!project.boqOverrides?.length) return []
  const keys = new Set(expandBoq(project).map(executionKey))
  return project.boqOverrides.filter((o) => keys.has(executionKey(o)))
}

type Protection = {
  tasks: ProjectTask[]
  protectedIds: string[]
  protectedSpaceIds?: string[]
  protectedSelections?: SpaceActivitySelection[]
}

export function assertProtectedMatrix(project: Project, context: Protection) {
  const spaces = new Map(
    project.unitTypes.flatMap((t) => t.spaces.map((s) => [JSON.stringify([t.id, s.id]), s] as const)),
  )
  const missingSpace = () =>
    conflict(
      'PROTECTED_SPACE',
      'حذف این فضا یا واحد مجاز نیست. برنامه ابلاغ‌شده یا سوابق پروژه، گزارش روزانه یا سند انبار به آن وابسته است.',
    )
  if (context.protectedSpaceIds?.some((id) => !spaces.has(id))) throw missingSpace()
  for (const { floorTypeId, spaceId, wbsActivityId } of context.protectedSelections ?? []) {
    const space = spaces.get(JSON.stringify([floorTypeId, spaceId]))
    if (!space) throw missingSpace()
    if (!space.wbsItemIds.includes(wbsActivityId))
      throw conflict('PROTECTED_ACTIVITY', 'این فعالیت در سوابق گزارش روزانه استفاده شده و قابل حذف نیست.')
  }
  const units = new Map(
    project.floorGroups.flatMap((g) =>
      g.floors.flatMap((f) =>
        floorUnits(f, g).map((u) => [JSON.stringify([f.id, u.id]), u.unitTypeId] as const),
      ),
    ),
  )
  const protectedIds = new Set(context.protectedIds)
  const quantities = new Map(expandBoq(project).map((row) => [executionKey(row), row.quantity.value]))
  for (const task of context.tasks) {
    if (!protectedIds.has(task.id) && task.source !== 'manual') continue
    const { floorId, unitId, spaceId } = task.location
    const typeId = units.get(JSON.stringify([floorId, unitId]))
    const space = spaces.get(JSON.stringify([typeId, spaceId]))
    if (!space) throw missingSpace()
    if (task.source === 'manual' || !task.wbsItemId) continue
    const key = executionKey({ ...task.location, wbsItemId: task.wbsItemId })
    if (!space.wbsItemIds.includes(task.wbsItemId) || !quantities.get(key))
      throw conflict(
        'PROTECTED_ACTIVITY',
        'حذف یا صفر کردن «' +
          task.name +
          '» مجاز نیست. این فعالیت به برنامه ابلاغ‌شده، سوابق پروژه، گزارش روزانه یا سند انبار متصل است.',
      )
  }
}
