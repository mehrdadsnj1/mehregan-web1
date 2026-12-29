import { j2d, d2j } from 'jalaali-js'
import type { GanttPlan } from './gantt'
import type { JalaliDate, Project, ProjectTask, TaskDependency } from '../types/project'
import type { MasterWbsItem } from '../types/wbs'
import { fa, searchKey } from '../utils/persian'
import { floorLabel, locationLookup, projectFloors } from './taskLocations'

export { floorLabel, projectFloors } from './taskLocations'

export const rowHeight = 44
export const zooms = [
  { value: 'day', label: 'روزانه' },
  { value: 'week', label: 'هفتگی' },
  { value: 'month', label: 'ماهانه' },
]
export type Timing = GanttPlan['schedule'][number]
export interface GanttFilters {
  floor: string
  specialty: string
  query: string
  critical: boolean
}
export interface Activity {
  id: string
  task: ProjectTask
  timing: Timing
  code: string
  space: string
  label: string
  specialty: string
  discipline: string
  changed: boolean
}
interface Group {
  id: string
  title: string
  level: 'floor' | 'unit'
  collapsed: boolean
  timing: Pick<Timing, 'es' | 'ef' | 'durationDays' | 'isCritical'>
}
export type GanttRow = Activity | Group

export function activityList(project: Project, plan: GanttPlan, wbs: MasterWbsItem[], changes: Set<string>) {
  const library = new Map(wbs.map((w) => [w.id, w]))
  const locate = locationLookup(project)
  return plan.tasks.map((task, i): Activity => {
    const place = locate(task.location, task.spaceName)
    const { floorId, unitId, spaceId } = task.location
    const location = task.catalogWbsCode
      ? [floorId !== unitId && place.floor, unitId !== spaceId && place.unit, place.space].filter(Boolean).join(' · ')
      : place.label
    const w = task.wbsItemId ? library.get(task.wbsItemId) : undefined
    const parent = w?.parentId ? library.get(w.parentId) : undefined
    return {
      id: task.id,
      task,
      timing: plan.schedule[i]!,
      space: place.space,
      code: fa(task.catalogWbsCode ?? w?.code ?? ''),
      label: location + ' · ' + fa(task.name),
      specialty: w?.kind === 'activity' ? w.specialty : task.catalogWbsCode ? '' : 'دستی',
      discipline: parent?.kind === 'group' ? parent.discipline : '',
      changed: changes.has(task.id),
    }
  })
}

function group(
  id: string,
  title: string,
  level: Group['level'],
  children: Activity[],
  collapsed: Set<string>,
): Group {
  const es = Math.min(...children.map((r) => r.timing.es))
  const ef = Math.max(...children.map((r) => r.timing.ef))
  return {
    id,
    title,
    level,
    collapsed: collapsed.has(id),
    timing: { es, ef, durationDays: ef - es, isCritical: children.some((r) => r.timing.isCritical) },
  }
}

export function visibleRows(
  project: Project,
  list: Activity[],
  filters: GanttFilters,
  collapsed: Set<string>,
) {
  const visible: GanttRow[] = []
  const query = searchKey(filters.query)
  const units = new Map<string, Activity[]>()
  for (const a of list) {
    const { floorId, unitId } = a.task.location
    if (
      (filters.critical && !a.timing.isCritical) ||
      (filters.floor && filters.floor !== floorId) ||
      (filters.specialty && ![a.specialty, a.discipline].includes(filters.specialty)) ||
      (query && !searchKey(a.label + a.code + a.specialty + a.discipline).includes(query))
    )
      continue
    if (project.setupMode === 'catalog_v2' && !project.floorGroups.length) {
      visible.push(a)
      continue
    }
    const key = JSON.stringify([floorId, unitId])
    const rows = units.get(key) ?? []
    rows.push(a)
    units.set(key, rows)
  }
  for (const f of projectFloors(project)) {
    const groups = f.units
      .map((u) => {
        const key = JSON.stringify([f.id, u.id])
        return { key, id: u.id, title: fa(u.label), tasks: units.get(key) ?? [] }
      })
      .filter((g) => g.tasks.length)
    if (!groups.length) continue
    const floor = group(
      'floor:' + f.id,
      floorLabel(f),
      'floor',
      groups.flatMap((g) => g.tasks),
      collapsed,
    )
    visible.push(floor)
    if (!floor.collapsed)
      for (const g of groups) {
        if (project.setupMode !== 'catalog_v2' || g.id !== f.id) {
          const unit = group('unit:' + g.key, g.title, 'unit', g.tasks, collapsed)
          visible.push(unit)
          if (unit.collapsed) continue
        }
        // Manual tasks are stored after the BOQ. Place them in execution order within their unit.
        if (g.tasks.some((row) => row.task.source === 'manual'))
          g.tasks.sort((a, b) => a.timing.es - b.timing.es)
        visible.push(...g.tasks)
      }
  }
  return visible
}

const months = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
]
function day(date: JalaliDate) {
  const [y, m, d] = date.split('/').map(Number) as [number, number, number]
  return j2d(y, m, d)
}
type Tick = { x: number; width: number; text: string }
export function timeScale(
  project: Project,
  duration: number,
  zoom: string,
  width: number,
  today: JalaliDate,
  compare: boolean,
) {
  const origin = day(project.startDate)
  const baseline = new Map<string, { es: number; ef: number }>()
  let first = 0,
    last = Math.max(1, duration)
  if (compare)
    for (const t of project.baseline?.tasks ?? []) {
      const es = day(t.startDate) - origin,
        ef = t.durationDays ? day(t.finishDate) - origin + 1 : es
      baseline.set(t.taskId, { es, ef })
      first = Math.min(first, es)
      last = Math.max(last, ef, es + 1)
    }
  const span = last - first
  const pixels = Math.max(zoom === 'day' ? 42 : zoom === 'week' ? 22 : 5, (width - 40) / span)
  const size = Math.ceil(span * pixels) + 40
  const x = (n: number) => size - 20 - Math.round((n - first) * pixels)
  const ticks: Tick[] = [],
    bands: Tick[] = []
  function tick(start: number, end: number, text: string) {
    return { x: x(end), width: x(start) - x(end), text: fa(text) }
  }
  for (let n = first; n < last;) {
    const { jy, jm, jd } = d2j(origin + n)
    const next = Math.min(last, (jm === 12 ? j2d(jy + 1, 1, 1) : j2d(jy, jm + 1, 1)) - origin)
    bands.push(tick(n, next, months[jm - 1] + ' ' + jy))
    if (zoom === 'month') ticks.push(tick(n, next, jd + ' – ' + (jd + next - n - 1)))
    n = next
  }
  if (zoom !== 'month') {
    const step = zoom === 'day' ? 1 : 7
    for (let n = first; n < last; n += step) {
      const { jd, jm } = d2j(origin + n)
      const end = Math.min(last, n + step)
      const finish = d2j(origin + end - 1)
      ticks.push(tick(n, end, step === 1 ? String(jd) : jm + '/' + jd + ' – ' + finish.jm + '/' + finish.jd))
    }
  }
  const now = day(today) - origin
  return { size, x, ticks, bands, baseline, today: now >= first && now < last ? x(now) : undefined }
}

export function barLayout(rows: GanttRow[], scale: ReturnType<typeof timeScale>) {
  return rows.map((row, index) => {
    const { x } = scale
    const start = x(row.timing.es),
      finish = x(row.timing.ef)
    const base = scale.baseline.get(row.id)
    return {
      row,
      start,
      finish,
      width: start - finish,
      y: index * rowHeight + rowHeight / 2,
      baseline: base && { x: x(base.ef), width: x(base.es) - x(base.ef) },
    }
  })
}
export type GanttBar = ReturnType<typeof barLayout>[number]

export function dependencyPaths(bars: GanttBar[], links: readonly TaskDependency[]) {
  const map = new Map(bars.filter((b) => 'task' in b.row).map((b) => [b.row.id, b]))
  return links.flatMap((d, i) => {
    const a = map.get(d.predecessorTaskId),
      b = map.get(d.successorTaskId)
    if (!a || !b) return []
    const start = d.type === 'SS' ? a.start : a.finish
    const end = d.type === 'FF' ? b.finish : b.start
    const out = start + (d.type === 'SS' ? 8 : -8),
      into = end + (d.type === 'FF' ? -9 : 9)
    const middle = a.y + (Math.sign(b.y - a.y) * rowHeight) / 2
    const path = 'M' + start + ' ' + a.y + ' H' + out + ' V' + middle + ' H' + into + ' V' + b.y + ' H' + end
    return [{ i, path, link: d, critical: a.row.timing.isCritical && b.row.timing.isCritical }]
  })
}
