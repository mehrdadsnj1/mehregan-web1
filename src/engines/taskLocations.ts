import type { Floor, Project, TaskLocation } from '../types/project'
import { fa } from '../utils/persian'
import { spaceLabel } from './boq'

export const projectFloors = (project: Project) => project.floorGroups.flatMap((g) => g.floors)
export const floorLabel = (f: Floor) => fa(f.label || 'طبقه ' + f.number)
export const samePlace = (a: TaskLocation, b: TaskLocation) =>
  a.floorId === b.floorId && a.unitId === b.unitId && a.spaceId === b.spaceId

export function placeLabel(floor: string, unit: string, space?: string) {
  return fa([floor, unit, space?.trim()].filter(Boolean).join(' · '))
}

// Task snapshots can retain the issued name even when a template has since changed.
export function locationLookup(project: Project) {
  const floors = new Map(projectFloors(project).map((f) => [f.id, f]))
  const units = new Map([...floors].map(([id, f]) => [id, new Map(f.units.map((u) => [u.id, u]))]))
  const names = new Map(
    project.unitTypes.map((t) => [t.id, new Map(t.spaces.map((s) => [s.id, spaceLabel(s)]))]),
  )
  return ({ floorId, unitId, spaceId }: TaskLocation, spaceName?: string) => {
    const f = floors.get(floorId)
    const u = units.get(floorId)?.get(unitId)
    const floor = f ? floorLabel(f) : fa(floorId)
    const unit = fa(u?.label || unitId)
    const space = fa(spaceName?.trim() || (u && names.get(u.unitTypeId)?.get(spaceId)) || '')
    return { floor, unit, space, label: placeLabel(floor, unit, space) }
  }
}
