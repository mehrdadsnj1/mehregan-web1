import type { Project, ProjectTask, TaskDependency, TaskLocation } from '../types/project'
import { anchor } from './projectWizard'
import { applySiteCapacity, calculateCPM, optimizeSchedule, type Network } from './scheduler'

export const newTaskId = 'new'
export type TaskLink = Omit<TaskDependency, 'source'>
export interface TaskEdit {
  crews: number
  startOffset?: number | null
  durationOverride?: number | null
  links?: TaskLink[]
}
export interface ManualTask extends TaskEdit {
  name: string
  durationOverride: number
  location: TaskLocation
}
export type GanttChange =
  | { kind: 'create'; input: ManualTask }
  | { kind: 'update'; id: string; input: TaskEdit }
  | { kind: 'delete'; id: string }
  | { kind: 'optimize'; target: number }

export function touchesTask(link: TaskLink, id: string) {
  return link.predecessorTaskId === id || link.successorTaskId === id
}

export function datedSchedule(project: Project, network: Network) {
  const date = anchor(project.startDate)
  const cpm = calculateCPM(network)
  const schedule = cpm.tasks.map((t) => ({
    ...t,
    startDate: date.offset(t.es),
    finishDate: date.offset(t.durationDays ? t.ef - 1 : t.es),
  }))
  return {
    ...network,
    schedule,
    durationDays: cpm.durationDays,
    critical: schedule.filter((t) => t.isCritical).length,
    finish: date.offset(cpm.tasks.reduce((last, t) => Math.max(last, t.ef - 1, t.es), 0)),
  }
}
export type GanttPlan = ReturnType<typeof datedSchedule>

function replaceLinks(network: Network, id: string, links: TaskLink[]) {
  const ids = new Map(network.tasks.map((t) => [t.id, t]))
  const previous = network.dependencies.filter((d) => d.source !== 'capacity' && touchesTask(d, id))
  const dependencies = network.dependencies.filter((d) => !touchesTask(d, id))
  const seen = new Set<string>()
  const pairs = new Map<string, boolean>()
  for (const edge of links) {
    const { predecessorTaskId: from, successorTaskId: to, type, lagDays } = edge
    if (!ids.has(from) || !ids.has(to) || !touchesTask(edge, id) || from === to)
      throw new Error('دو طرف رابطه باید دو فعالیت متفاوت از همین پروژه باشند.')
    const key = JSON.stringify([from, to, type])
    if (seen.has(key)) throw new Error('رابطه تکراری است.')
    seen.add(key)
    const old = previous.find(
      (d) =>
        d.predecessorTaskId === from && d.successorTaskId === to && d.type === type && d.lagDays === lagDays,
    )
    const pair = JSON.stringify([from, to])
    if (pairs.has(pair) && (!old || !pairs.get(pair))) throw new Error('رابطه تکراری است.')
    pairs.set(pair, !!old)
    if ((!old && type !== 'FS' && type !== 'SS') || !Number.isSafeInteger(lagDays))
      throw new Error('نوع رابطه یا تعداد روزهای تأخیر معتبر نیست.')
    dependencies.push(
      old ?? { predecessorTaskId: from, successorTaskId: to, type, lagDays, source: 'manual' },
    )
  }
  const retained = new Set(dependencies)
  if (dependencies.length === network.dependencies.length && previous.every((d) => retained.has(d)))
    return network.dependencies
  for (const d of previous) {
    if (retained.has(d)) continue
    if (d.type === 'FF') throw new Error('رابطه پایان به پایان باید حفظ شود.')
    const next = ids.get(d.successorTaskId)!
    next.removedPredecessors = [...new Set([...(next.removedPredecessors ?? []), d.predecessorTaskId])]
  }
  return dependencies
}

function manualTask(project: Project, input: ManualTask, id: string): ProjectTask {
  const { floorId, unitId, spaceId } = input.location
  const floor = project.floorGroups.flatMap((g) => g.floors).find((f) => f.id === floorId)
  const unit = floor?.units.find((u) => u.id === unitId)
  const type = project.unitTypes.find((t) => t.id === unit?.unitTypeId)
  if (!type?.spaces.some((s) => s.id === spaceId)) throw new Error('طبقه، واحد و فضا را انتخاب کنید.')
  if (!input.name.trim() || !Number.isSafeInteger(input.durationOverride) || input.durationOverride < 1)
    throw new Error('عنوان و مدت فعالیت دستی را وارد کنید.')
  return {
    id,
    projectId: project.id,
    source: 'manual',
    name: input.name.trim(),
    location: { floorId, unitId, spaceId },
    crews: input.crews,
    maxCrews: project.execution?.maxCrews ?? 1,
    volume: { value: input.durationOverride * input.crews, unit: 'اکیپ‌روز' },
    dailyRate: 1,
    spaceReady: false,
    progressPercent: 0,
    requiredMaterials: [],
  }
}

export function simulateGantt(project: Project, network: Network, target: number) {
  const result = optimizeSchedule(network, target, project.execution?.maxCrews)
  const changes = new Map(result.adjustments.map((a) => [a.taskId, a.suggestedCrews]))
  const tasks = network.tasks.map((t) => {
    const crews = changes.get(t.id)
    return crews ? { ...t, crews, crewOverride: true } : t
  })
  const plan = datedSchedule(project, applySiteCapacity({ ...network, tasks }, project.execution?.maxCrews))
  return { ...result, plan, target }
}

type ResolvedChange =
  Exclude<GanttChange, { kind: 'create' }> | { kind: 'create'; id: string; input: ManualTask }
export function reviseGantt(project: Project, network: Network, change: ResolvedChange) {
  if (change.kind === 'optimize') {
    const result = simulateGantt(project, network, change.target)
    if (!result.adjustments.length) throw new Error('پیشنهادی برای اعمال وجود ندارد.')
    return result.plan
  }
  const { id } = change
  const tasks = network.tasks.map((t) => ({ ...t }))
  const original = network.dependencies.filter((d) => d.source !== 'capacity')
  let dependencies: readonly TaskDependency[] = original
  if (change.kind === 'create') tasks.push(manualTask(project, change.input, id))
  const task = tasks.find((t) => t.id === id)
  if (!task) throw new Error('فعالیت در این پروژه موجود نیست.')
  if (change.kind === 'delete') {
    if (task.source !== 'manual') throw new Error('فقط حذف فعالیت دستی مجاز است.')
    tasks.splice(tasks.indexOf(task), 1)
    dependencies = dependencies.filter((d) => !touchesTask(d, id))
    for (const t of tasks)
      if (t.removedPredecessors) t.removedPredecessors = t.removedPredecessors.filter((p) => p !== id)
  } else {
    const { crews, durationOverride, startOffset, links } = change.input
    if (
      !Number.isSafeInteger(crews) ||
      crews < 1 ||
      crews > Math.min(task.maxCrews, project.execution?.maxCrews ?? Infinity)
    )
      throw new Error('تعداد اکیپ خارج از ظرفیت مجاز است.')
    if (crews !== task.crews) task.crewOverride = true
    task.crews = crews
    if (startOffset === null) delete task.startOffset
    else if (startOffset !== undefined) task.startOffset = startOffset
    if (task.isMilestone && durationOverride != null) throw new Error('مدت نقطه عطف باید صفر باشد.')
    if (durationOverride === null) delete task.durationOverride
    else if (durationOverride !== undefined) task.durationOverride = durationOverride
    if (links) {
      const resolved =
        change.kind === 'create'
          ? links.map((d) => ({
              ...d,
              predecessorTaskId: d.predecessorTaskId === newTaskId ? id : d.predecessorTaskId,
              successorTaskId: d.successorTaskId === newTaskId ? id : d.successorTaskId,
            }))
          : links
      dependencies = replaceLinks({ tasks, dependencies }, id, resolved)
    }
    if (
      change.kind === 'update' &&
      dependencies === original &&
      JSON.stringify(task) === JSON.stringify(network.tasks.find((t) => t.id === id))
    )
      return datedSchedule(project, network)
  }
  try {
    return datedSchedule(project, applySiteCapacity({ tasks, dependencies }, project.execution?.maxCrews))
  } catch (e) {
    if ((e as Error).message === 'Dependency cycle') throw new Error('رابطه دوری بین فعالیت‌ها مجاز نیست.')
    throw e
  }
}
