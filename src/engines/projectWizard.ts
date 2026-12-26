import { uuid } from '../utils/crypto'
import { d2j, j2d, isValidJalaaliDate, toGregorian, toJalaali } from 'jalaali-js'
import type {
  ExecutionConfig,
  Floor,
  FloorGroup,
  JalaliDate,
  Project,
  ProjectTask,
  TaskDependency,
  TaskLocation,
  UnitSpace,
  UnitType,
} from '../types/project'
import { spaceTypes, type MasterWbsItem, type SpaceType } from '../types/wbs'
import { fa, latinDigits, searchKey } from '../utils/persian'
import { isActivity } from './wbsRules'
import { floorUnits, normalizeMatrix, spaceLabel } from './boqExpansion'

export type SetupProject = Project & { code: string; execution: ExecutionConfig }
export const uid = () => uuid()
export function anchor(date: string) {
  const [y, m, d] = latinDigits(date).split('/').map(Number) as [number, number, number]
  if (!/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(latinDigits(date)) || !isValidJalaaliDate(y, m, d))
    throw new Error('تاریخ شروع شمسی معتبر نیست. نمونه ۱۴۰۵/۰۱/۲۶')
  const { gy, gm, gd } = toGregorian(y, m, d)
  const iso = [gy, String(gm).padStart(2, '0'), String(gd).padStart(2, '0')].join('-')
  const origin = j2d(y, m, d)
  function offset(days: number): JalaliDate {
    const { jy, jm, jd } = d2j(origin + days)
    return `${jy}/${jm}/${jd}`
  }
  return { iso, offset }
}

export function spaceType(unit: UnitType, space: UnitSpace): SpaceType {
  return (
    space.type ??
    (unit.kind === 'common'
      ? 'مشاعات'
      : (spaceTypes.find((t) => searchKey(space.name).includes(searchKey(t))) ?? 'کل واحد'))
  )
}

// Resolve by both floor and unit. Older projects can reuse unit IDs on other floors.
export function locationTypes(project: Project) {
  const types = new Map(project.unitTypes.map((type) => [type.id, type]))
  const units = new Map<string, string>()
  for (const group of project.floorGroups)
    for (const floor of group.floors)
      for (const unit of floorUnits(floor, group)) units.set(JSON.stringify([floor.id, unit.id]), unit.unitTypeId)
  return ({ floorId, unitId }: TaskLocation) => {
    const typeId = units.get(JSON.stringify([floorId, unitId]))
    return typeId ? types.get(typeId) : undefined
  }
}

export function migrateProjects(data: {
  projects: Project[]
  tasks?: ProjectTask[]
  dependencies?: readonly TaskDependency[]
  wbs?: MasterWbsItem[]
}) {
  for (const project of data.projects) {
    project.code ??= project.id
    if (!project.startISO) {
      try {
        project.startISO = anchor(project.startDate).iso
      } catch {
        /* Let the editor repair legacy dates. */
      }
    }
    for (const unit of project.unitTypes)
      for (const space of unit.spaces) space.type ??= spaceType(unit, space)
    normalizeMatrix(project)
    const tasks = data.tasks?.filter((t) => t.projectId === project.id) ?? []
    const typeAt = locationTypes(project)
    for (const task of tasks) {
      if (task.spaceName || task.source !== 'wbs') continue
      const space = typeAt(task.location)?.spaces.find((s) => s.id === task.location.spaceId)
      if (space) task.spaceName = spaceLabel(space)
    }
    if (project.execution) continue
    const ids = new Set(tasks.map((t) => t.id))
    const specialties: ExecutionConfig['specialties'] = []
    for (const item of data.wbs?.filter(isActivity) ?? []) {
      const task = tasks.find((t) => t.wbsItemId === item.id)
      if (task && !specialties.some((s) => s.specialty === item.specialty))
        specialties.push({ specialty: item.specialty, crews: task.crews, maxCrews: task.maxCrews })
    }
    project.execution = {
      crewContinuity: !!data.dependencies?.some(
        (d) => d.source === 'crewContinuity' && ids.has(d.successorTaskId),
      ),
      maxCrews: Math.max(
        6,
        tasks.reduce((sum, t) => sum + t.crews, 0),
      ),
      specialties,
    }
  }
}

export function newSpace(type: SpaceType, number: number, wbs: MasterWbsItem[]): UnitSpace {
  return {
    id: uid(),
    type,
    number,
    name: type,
    wbsItemIds: wbs
      .filter(isActivity)
      .filter((item) => item.spaceTypes.includes(type))
      .map((item) => item.id),
  }
}

export function newUnit(kind: UnitType['kind'], name: string, wbs: MasterWbsItem[]): UnitType {
  return {
    id: uid(),
    kind,
    name,
    spaces:
      kind === 'common'
        ? [newSpace('مشاعات', 1, wbs)]
        : [newSpace('کل واحد', 1, wbs), newSpace('پذیرایی', 1, wbs)],
  }
}

export function addFloor(project: Project, group?: FloorGroup) {
  const number = Math.max(0, ...project.floorGroups.flatMap((g) => g.floors.map((f) => f.number))) + 1
  const floor: Floor = { id: uid(), number, label: 'طبقه ' + fa(number), units: [] }
  if (!group) {
    const last = project.floorGroups[project.floorGroups.length - 1]
    group = {
      id: uid(),
      floorMode: last?.floorMode ?? 'parallel',
      unitMode: last?.unitMode ?? 'parallel',
      overlapDays: last?.overlapDays ?? 0,
      floors: [],
      unitsPerFloor: project.unitTypes.map((t, i) => ({ unitTypeId: t.id, count: i === 0 ? 1 : 0 })),
    }
    project.floorGroups.push(group)
  }
  group.floors.push(floor)
  materializeUnits(project, group)
}

export function newProject(wbs: MasterWbsItem[]): SetupProject {
  const { jy, jm, jd } = toJalaali(new Date())
  const project: SetupProject = {
    id: uid(),
    name: '',
    code: '',
    startDate: `${jy}/${jm}/${jd}`,
    unitTypes: [newUnit('private', 'تیپ A', wbs)],
    floorGroups: [],
    boq: [],
    execution: { crewContinuity: true, maxCrews: 6, specialties: [] },
  }
  addFloor(project)
  normalizeMatrix(project)
  // There is no saved selection to compare with until the first publication.
  delete project.selectionHash
  return project
}

// Keep the scheduler's historical fallback IDs when materializing implicit units.
export function materializeUnits(project: Project, group: FloorGroup) {
  for (const floor of group.floors) {
    if (floor.units.length) continue
    for (const { unitTypeId, count } of group.unitsPerFloor) {
      if (!Number.isSafeInteger(count) || count < 0 || count > 10000)
        throw new Error('تعداد واحدها معتبر نیست.')
      const type = project.unitTypes.find((t) => t.id === unitTypeId)
      for (let i = 0; i < count; i++)
        floor.units.push({
          id: JSON.stringify([floor.id, unitTypeId, i]),
          unitTypeId,
          label: (type?.name ?? '') + ' ' + fa(i + 1),
        })
    }
  }
}

export function counts(project: Project, floor: Floor) {
  return project.unitTypes.map((t) => ({
    unitTypeId: t.id,
    count: floor.units.filter((u) => u.unitTypeId === t.id).length,
  }))
}

export function prepareLayout(project: Project) {
  // Explicit floors from older backups override their group's defaults.
  project.floorGroups = project.floorGroups.flatMap((group) => {
    materializeUnits(project, group)
    const result: FloorGroup[] = []
    for (const floor of group.floors) {
      floor.label ??= floor.number === 0 ? 'همکف' : 'طبقه ' + fa(floor.number)
      const unitsPerFloor = counts(project, floor)
      const last = result[result.length - 1]
      if (last && JSON.stringify(last.unitsPerFloor) === JSON.stringify(unitsPerFloor))
        last.floors.push(floor)
      else result.push({ ...group, id: result.length ? uid() : group.id, unitsPerFloor, floors: [floor] })
    }
    return result
  })
}

export function setCount(
  group: FloorGroup,
  type: UnitType,
  count: number,
  saved?: ReadonlyMap<string, Floor['units']>,
) {
  const line = group.unitsPerFloor.find((u) => u.unitTypeId === type.id)!
  line.count = count
  if (!Number.isSafeInteger(count) || count < 0 || count > 10000) return
  for (const floor of group.floors) {
    // Typing a multi-digit count can temporarily remove existing units. Restore
    // them in original order so linked reports and task IDs survive the edit.
    const original = saved?.get(floor.id) ?? []
    const order = new Map(original.map((u, i) => [u.id, i]))
    const present = new Set(floor.units.map((u) => u.id))
    for (const unit of original)
      if (unit.unitTypeId === type.id && !present.has(unit.id)) floor.units.push(unit)
    if (order.size)
      floor.units.sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size))
    let n = 0
    floor.units = floor.units.filter((u) => u.unitTypeId !== type.id || ++n <= count)
    while (n < count) floor.units.push({ id: uid(), unitTypeId: type.id, label: type.name + ' ' + fa(++n) })
  }
}

export function validateIdentity(project: Project) {
  if (!project.name.trim() || !project.code?.trim()) throw new Error('نام و کد پروژه را وارد کنید.')
  anchor(project.startDate)
  const unique = (values: string[]) => values.every(Boolean) && new Set(values).size === values.length
  if (
    !project.unitTypes.length ||
    !unique(project.unitTypes.map((t) => t.id)) ||
    !unique(project.unitTypes.map((t) => searchKey(t.name)))
  )
    throw new Error('نام تیپ‌ها باید مشخص و یکتا باشد.')
  for (const type of project.unitTypes) {
    if (type.area !== undefined && (!Number.isFinite(type.area) || type.area < 0))
      throw new Error('مساحت تیپ معتبر نیست.')
    if (
      !type.spaces.length ||
      !unique(type.spaces.map((s) => s.id)) ||
      !unique(type.spaces.map((s) => searchKey(s.name) + '/' + s.number)) ||
      type.spaces.some((s) =>
        !s.name.trim() || !Number.isSafeInteger(s.number) || s.number < 1 ||
        (s.sortOrder !== undefined && (!Number.isSafeInteger(s.sortOrder) || s.sortOrder < 0)),
      )
    )
      throw new Error('نام و شماره فضاها را در «' + type.name + '» بررسی کنید.')
  }
  const floors = project.floorGroups.flatMap((g) => g.floors)
  if (
    !floors.length ||
    !unique(floors.map((f) => f.id)) ||
    !unique(floors.map((f) => searchKey(f.label ?? String(f.number))))
  )
    throw new Error('نام طبقات را وارد کنید. نام تکراری مجاز نیست.')
  for (const group of project.floorGroups) {
    if (
      !group.floors.length ||
      group.unitsPerFloor.length !== project.unitTypes.length ||
      !unique(group.unitsPerFloor.map((t) => t.unitTypeId)) ||
      group.unitsPerFloor.some(
        (u) =>
          !Number.isSafeInteger(u.count) ||
          u.count < 0 ||
          u.count > 10000 ||
          !project.unitTypes.some((t) => t.id === u.unitTypeId),
      )
    )
      throw new Error('تعداد هر تیپ در طبقه باید عدد صحیح بین ۰ و ۱۰٬۰۰۰ باشد.')
    for (const floor of group.floors) {
      if (
        !floor.units.length ||
        !unique(floor.units.map((u) => u.id)) ||
        floor.units.some((u) => !project.unitTypes.some((t) => t.id === u.unitTypeId)) ||
        group.unitsPerFloor.some(
          (t) => floor.units.filter((u) => u.unitTypeId === t.unitTypeId).length !== t.count,
        )
      )
        throw new Error('ترکیب واحدهای هر طبقه را بررسی کنید. حداقل یک واحد یا مشاعات لازم است.')
    }
  }
}

export function validateExecution(project: SetupProject) {
  const { specialties, maxCrews } = project.execution
  const positive = (n: number) => Number.isSafeInteger(n) && n > 0
  if (
    !positive(maxCrews) ||
    new Set(specialties.map((s) => s.specialty)).size !== specialties.length ||
    specialties.some(
      (s) => !positive(s.crews) || !positive(s.maxCrews) || s.crews > Math.min(s.maxCrews, maxCrews),
    )
  )
    throw new Error('تعداد اکیپ باید عدد صحیح مثبت و در محدوده ظرفیت تخصص و کارگاه باشد.')
  if (project.floorGroups.some((g) => !Number.isSafeInteger(g.overlapDays ?? 0) || (g.overlapDays ?? 0) < 0))
    throw new Error('هم‌پوشانی طبقات باید تعداد روز صحیح و نامنفی باشد.')
}
