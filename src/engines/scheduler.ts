import { Decimal } from 'decimal.js'
import { expandBoq, floorUnits, type ExpandedBoqLine } from './boqExpansion'
import type { CrewRecommendation, Project, ProjectTask, TaskDependency } from '../types/project'
import type { MasterWbsDependency, MasterWbsItem, MasterWbsResourceRule } from '../types/wbs'

export function calculateDuration(volume: number, dailyRate: number, crewCount: number): number {
  if (!Number.isFinite(volume) || volume < 0 || !Number.isFinite(dailyRate) || dailyRate <= 0 ||
      !Number.isSafeInteger(crewCount) || crewCount < 1) {
    throw new RangeError('Invalid volume, daily rate or crew count')
  }
  const days = new Decimal(volume).div(new Decimal(dailyRate).times(crewCount)).ceil().toNumber()
  if (!Number.isSafeInteger(days)) throw new RangeError('Duration exceeds supported range')
  return Math.max(1, days)
}

export function resourceForVolume(rule: MasterWbsResourceRule, volume: number) {
  if (rule.kind !== 'material' || !rule.perUnit) return rule
  const value = new Decimal(rule.quantity.value).times(volume).toNumber()
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Invalid material quantity')
  return { ...rule, perUnit: false, quantity: { ...rule.quantity, value } }
}

export interface Network {
  tasks: readonly ProjectTask[]
  dependencies: readonly TaskDependency[]
}

interface ExpansionOptions {
  productivity?: 'standard' | 'minimum'
  crewContinuity?: boolean
  assignments?: ReadonlyMap<string, {
    specialty?: string
    contractorId?: string
    crewId?: string
    crews: number
    maxCrews: number
  }>
  manualTasks?: readonly Extract<ProjectTask, { source: 'manual' }>[]
  previousTasks?: ReadonlyMap<string, ProjectTask>
  manualLinks?: readonly Omit<TaskDependency, 'source'>[]
}

export function expandProject(
  project: Project,
  wbs: readonly MasterWbsItem[],
  links: readonly MasterWbsDependency[],
  options: ExpansionOptions = {},
): Network {
  const activities = new Map(wbs.map(item => [item.id, item]))
  const unitTypes = new Map(project.unitTypes.map(type => [type.id, type]))
  const volumes = new Map<string, ExpandedBoqLine[]>()
  for (const row of expandBoq(project, true)) {
    if (row.quantity.value === 0) continue
    const key = JSON.stringify([row.floorId, row.unitId])
    const rows = volumes.get(key) ?? []
    rows.push(row)
    volumes.set(key, rows)
  }
  const tasks: ProjectTask[] = []
  const edges = new Map<string, TaskDependency>()
  const lastCrew = new Map<string, ProjectTask[]>()

  function add(edge: TaskDependency) {
    const key = JSON.stringify([edge.predecessorTaskId, edge.successorTaskId, edge.type])
    const old = edges.get(key)
    if (!old || edge.lagDays > old.lagDays) edges.set(key, edge)
  }

  function chain(previous: ProjectTask[], next: ProjectTask[], source: 'layout' | 'crewContinuity', overlapDays = 0) {
    for (const before of previous) {
      for (const after of next) {
        add({ predecessorTaskId: before.id, successorTaskId: after.id, type: 'FS', lagDays: overlapDays ? -overlapDays : 0, source })
      }
    }
  }

  function expandUnit(floorId: string, unitId: string, unitTypeId: string) {
    const unitType = unitTypes.get(unitTypeId)
    if (!unitType) throw new Error('Unknown unit type: ' + unitTypeId)
    const unitTasks: ProjectTask[] = []
    const crews = new Map<string, ProjectTask[]>()
    for (const line of volumes.get(JSON.stringify([floorId, unitId])) ?? []) {
      const item = activities.get(line.wbsItemId)
      const space = unitType.spaces.find(s => s.id === line.spaceId)
      if (item?.kind !== 'activity' || !space?.wbsItemIds.includes(item.id) || item.unit !== line.quantity.unit) {
        throw new Error('Invalid BOQ activity, space or unit: ' + line.wbsItemId)
      }
      const assignment = options.assignments?.get(item.id)
      const setting = project.execution?.specialties.find(s => s.specialty === item.specialty)
      const { averageDailyRate, minimumDailyRate } = item.productivity
      const task: ProjectTask = {
        id: JSON.stringify([project.id, floorId, unitId, space.id, item.id]),
        projectId: project.id, source: 'wbs', wbsItemId: item.id, name: item.name,
        location: { floorId, unitId, spaceId: space.id }, spaceName: line.spaceName, volume: line.quantity,
        dailyRate: options.productivity === 'minimum' ? minimumDailyRate : averageDailyRate,
        crews: assignment?.crews ?? setting?.crews ?? 1,
        maxCrews: assignment?.maxCrews ?? setting?.maxCrews ?? 1,
        ...(assignment?.crewId && { crewId: assignment.crewId }),
        ...(assignment?.contractorId && { contractorId: assignment.contractorId }),
        progressPercent: 0, spaceReady: false,
        requiredMaterials: item.prerequisites.flatMap(rule => {
          const amount = resourceForVolume(rule, line.quantity.value)
          return amount.kind === 'material' ? [{ itemId: amount.itemId, quantity: amount.quantity }] : []
        }),
      }
      const previous = options.previousTasks?.get(task.id)
      if (previous) {
        if (previous.crewOverride) {
          task.crews = previous.crews
          task.crewOverride = true
        }
        if (previous.startOffset !== undefined) task.startOffset = previous.startOffset
        if (previous.durationOverride !== undefined) task.durationOverride = previous.durationOverride
        if (previous.removedPredecessors) task.removedPredecessors = previous.removedPredecessors
        task.progressPercent = previous.progressPercent
        if (previous.status) task.status = previous.status
        if (previous.approvedQuantity !== undefined) task.approvedQuantity = previous.approvedQuantity
        if (previous.appliedReportIds) task.appliedReportIds = previous.appliedReportIds
        task.spaceReady = previous.spaceReady
        if (previous.availableFrom) task.availableFrom = previous.availableFrom
        if (previous.contractorId) task.contractorId = previous.contractorId
        if (previous.crewId) task.crewId = previous.crewId
      }
      unitTasks.push(task)
      const specialty = assignment?.specialty ?? (project.execution ? item.specialty : item.productivity.baseCrew[0]?.trade) ?? item.name
      const key = JSON.stringify([task.contractorId, task.crewId, specialty])
      const batch = crews.get(key) ?? []
      batch.push(task)
      crews.set(key, batch)
    }
    for (const link of links) {
      const matches = (id: string) => unitTasks.filter(t => t.source === 'wbs' && t.wbsItemId === id)
      const predecessors = matches(link.predecessorId)
      for (const next of matches(link.successorId)) {
        const sameSpace = predecessors.filter(t => t.location.spaceId === next.location.spaceId)
        for (const prev of sameSpace.length ? sameSpace : predecessors) {
          add({ predecessorTaskId: prev.id, successorTaskId: next.id,
            type: link.type, lagDays: link.lagDays, source: 'wbs' })
        }
      }
    }
    if (options.crewContinuity ?? project.execution?.crewContinuity) {
      for (const [key, batch] of crews) {
        chain(lastCrew.get(key) ?? [], batch, 'crewContinuity')
        lastCrew.set(key, batch)
      }
    }
    return unitTasks
  }

  let previousFloor: ProjectTask[] = []
  for (const group of project.floorGroups) {
    if (!Number.isSafeInteger(group.overlapDays ?? 0) || (group.overlapDays ?? 0) < 0)
      throw new RangeError('Invalid floor overlap')
    for (const floor of group.floors) {
      const floorTasks: ProjectTask[] = []
      let previousUnit: ProjectTask[] = []
      for (const unit of floorUnits(floor, group)) {
        const current = expandUnit(floor.id, unit.id, unit.unitTypeId)
        if (!current.length) continue
        if (group.unitMode === 'serial') chain(previousUnit, current, 'layout')
        floorTasks.push(...current)
        previousUnit = current
      }
      if (!floorTasks.length) continue
      if (group.floorMode === 'serial') chain(previousFloor, floorTasks, 'layout', group.overlapDays)
      tasks.push(...floorTasks)
      previousFloor = floorTasks
    }
  }

  for (const task of options.manualTasks ?? []) {
    if (task.projectId !== project.id) throw new Error('Manual task belongs to another project')
    tasks.push(task)
  }
  const manual = options.manualLinks ?? []
  const overridden = new Set(manual.map(m => JSON.stringify([m.predecessorTaskId, m.successorTaskId])))
  for (const task of tasks)
    for (const id of task.removedPredecessors ?? []) overridden.add(JSON.stringify([id, task.id]))
  const dependencies = [...edges.values()].filter(edge =>
    !overridden.has(JSON.stringify([edge.predecessorTaskId, edge.successorTaskId])))
  for (const link of manual) dependencies.push({ ...link, source: 'manual' })
  if (project.execution) limitSiteCrews(tasks, dependencies, project.execution.maxCrews)
  return { tasks, dependencies }
}

export function applySiteCapacity(network: Network, limit?: number): Network {
  if (limit === undefined) return network
  const dependencies = network.dependencies.filter(d => d.source !== 'capacity')
  limitSiteCrews(network.tasks, dependencies, limit)
  return { tasks: network.tasks, dependencies }
}

// Reserve crew slots in dependency order. A slot can only be reused after its owner finishes.
function limitSiteCrews(tasks: readonly ProjectTask[], dependencies: TaskDependency[], limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1 || tasks.some(t => t.crews > limit))
    throw new RangeError('Invalid site capacity')
  if (tasks.reduce((sum,t) => sum + t.crews, 0) <= limit) return
  const { tasks: timings } = calculateCPM({tasks,dependencies})
  const events = timings.flatMap((t,i) => [
    { day: t.es, change: tasks[i]!.crews }, { day: t.ef, change: -tasks[i]!.crews },
  ]).sort((a,b) => a.day - b.day || a.change - b.change)
  let peak = 0
  if (!events.some(e => (peak += e.change) > limit)) return

  const nodes = new Map(tasks.map((task, i) => [task.id, {
    task, timing:timings[i]!, incoming:0, outgoing:[] as TaskDependency[], start:task.startOffset ?? 0,
  }]))
  for (const edge of dependencies) {
    nodes.get(edge.successorTaskId)!.incoming++
    nodes.get(edge.predecessorTaskId)!.outgoing.push(edge)
  }
  const ready = [...nodes.values()].filter(n => !n.incoming)
  const slots: {id:string; free:number; count:number}[] = [{ id:'', free:0, count:limit }]
  while (ready.length) {
    ready.sort((a,b) => Math.max(a.start,a.timing.es) - Math.max(b.start,b.timing.es))
    const node = ready.shift()!
    const { task, timing } = node
    let remaining = task.isMilestone ? 0 : task.crews
    slots.sort((a,b) => a.free - b.free)
    while (remaining > 0) {
      const slot = slots[0]!
      const used = Math.min(remaining, slot.count)
      remaining -= used
      slot.count -= used
      if (slot.free > node.start) {
        dependencies.push({predecessorTaskId:slot.id, successorTaskId:task.id,type:'FS',lagDays:0,source:'capacity'})
        node.start = slot.free
      }
      if (!slot.count) slots.shift()
    }
    const finish = node.start + timing.durationDays
    if (!task.isMilestone) slots.push({id:task.id,free:finish,count:task.crews})
    for (const edge of node.outgoing) {
      const next = nodes.get(edge.successorTaskId)!
      const bound = { FS:finish, SS:node.start, FF:finish-next.timing.durationDays }
      next.start = Math.max(next.start,bound[edge.type] + edge.lagDays)
      if (--next.incoming === 0) ready.push(next)
    }
  }
}

export interface CpmTask {
  taskId: string
  durationDays: number
  es: number
  ef: number
  ls: number
  lf: number
  totalFloat: number
  isCritical: boolean
}

// Day zero is the project start. Finish offsets are exclusive.
export function calculateCPM({ tasks, dependencies }: Network) {
  const nodes = tasks.map(task => {
    if (!Number.isSafeInteger(task.crews) || task.crews < 1 || !Number.isSafeInteger(task.maxCrews) || task.crews > task.maxCrews) {
      throw new RangeError('Invalid crew capacity: ' + task.id)
    }
    const durationDays = task.isMilestone ? 0 :
      task.durationOverride ?? task.manualDurationDays ?? calculateDuration(task.volume.value, task.dailyRate ?? 0, task.crews)
    const es = task.startOffset ?? 0
    if (!Number.isSafeInteger(durationDays) || (!task.isMilestone && durationDays < 1) || !Number.isSafeInteger(es) || es < 0)
      throw new RangeError('مدت یا فاصله از شروع پروژه معتبر نیست.')
    return { taskId: task.id, durationDays, es, ls: 0, incoming: 0,
      outgoing: [] as { to: number; offset: number }[] }
  })
  const index = new Map(tasks.map((task, i) => [task.id, i]))
  if (index.size !== tasks.length) throw new Error('Duplicate task ID')
  for (const edge of dependencies) {
    const i = index.get(edge.predecessorTaskId)
    const j = index.get(edge.successorTaskId)
    if (i === undefined || j === undefined) throw new Error('Unknown dependency endpoint')
    if (!Number.isSafeInteger(edge.lagDays)) throw new RangeError('Invalid lag')
    const before = nodes[i]!
    const after = nodes[j]!
    // Each dependency is a lower bound on the difference between start times.
    const offsets = { FS: before.durationDays, SS: 0, FF: before.durationDays - after.durationDays }
    before.outgoing.push({ to: j, offset: offsets[edge.type] + edge.lagDays })
    after.incoming++
  }

  const order = nodes.filter(node => !node.incoming)
  let durationDays = 0
  for (const node of order) {
    durationDays = Math.max(durationDays, node.es + node.durationDays)
    for (const { to, offset } of node.outgoing) {
      const next = nodes[to]!
      next.es = Math.max(next.es, node.es + offset)
      if (--next.incoming === 0) order.push(next)
    }
  }
  if (order.length !== tasks.length) throw new Error('Dependency cycle')
  for (const node of order.reverse()) {
    node.ls = durationDays - node.durationDays
    for (const { to, offset } of node.outgoing) {
      node.ls = Math.min(node.ls, nodes[to]!.ls - offset)
    }
  }
  const timings: CpmTask[] = nodes.map(({ taskId, durationDays, es, ls }) => ({
    taskId, durationDays, es, ef: es + durationDays, ls, lf: ls + durationDays,
    totalFloat: ls - es, isCritical: ls === es,
  }))
  return { durationDays, tasks: timings }
}

// Compress tied critical paths together, then trim unnecessary crews while preserving the goal.
export function optimizeSchedule(network: Network, targetDays: number, siteLimit?: number) {
  if (!Number.isSafeInteger(targetDays) || targetDays < 1) throw new RangeError('Invalid target')
  const tasks = network.tasks.map(task => ({ ...task, maxCrews: Math.min(task.maxCrews, siteLimit ?? Infinity) }))
  const simulate = () => calculateCPM(applySiteCapacity({ tasks, dependencies: network.dependencies }, siteLimit))
  const baseline = simulate()
  const finishBound = new Set(network.dependencies.filter(d => d.type === 'FF').map(d => d.successorTaskId))
  const startDrivers = new Set(network.dependencies.filter(d => d.type === 'SS').map(d => d.predecessorTaskId))
  let schedule = baseline
  while (schedule.durationDays > targetDays) {
    const changed = new Map<number, number>()
    schedule.tasks.forEach((timing, i) => {
      const task = tasks[i]!
      if (timing.isCritical && !task.durationOverride && !task.manualDurationDays && task.progressPercent < 100 && timing.durationDays > 1 && task.crews < task.maxCrews) {
        changed.set(i, task.crews)
        task.crews = task.maxCrews
      }
    })
    if (!changed.size) break
    let candidate = simulate()
    // Shortening an FF successor can delay its start and an outgoing SS chain.
    for (const [i, original] of changed) {
      const task = tasks[i]!
      if (!finishBound.has(task.id) || !startDrivers.has(task.id)) continue
      let best = task.crews
      for (let count = original; count < task.maxCrews; count++) {
        task.crews = count
        const trial = simulate()
        if (trial.durationDays <= candidate.durationDays) {
          candidate = trial
          best = count
        }
        if (trial.tasks[i]!.durationDays === 1) break
      }
      task.crews = best
    }
    if (candidate.durationDays >= schedule.durationDays) {
      for (const [i, crews] of changed) tasks[i]!.crews = crews
      // Maxing out tied paths can serialize them. Try smaller increases under a shared site cap.
      if (siteLimit === undefined) break
      let best = schedule
      let counts: number[] = []
      const trial = () => {
        const result = simulate()
        if (result.durationDays < best.durationDays) {
          best = result
          counts = tasks.map(t => t.crews)
        }
      }
      for (const [i, crews] of changed) {
        const task = tasks[i]!
        task.crews = Math.min(task.maxCrews, crews + 1)
        trial()
        task.crews = crews
      }
      for (const [i, crews] of changed) tasks[i]!.crews = crews + 1
      trial()
      for (const [i, crews] of changed) tasks[i]!.crews = counts[i] ?? crews
      if (!counts.length) break
      candidate = best
    }
    schedule = candidate
  }

  const goal = Math.max(schedule.durationDays, targetDays)
  tasks.forEach((task, i) => {
    let low = network.tasks[i]!.crews
    let high = task.crews
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      task.crews = mid
      if (simulate().durationDays <= goal) high = mid
      else low = mid + 1
    }
    task.crews = high
  })
  const simulated = simulate()
  const adjustments: CrewRecommendation[] = []
  tasks.forEach((task, i) => {
    if (task.crews > network.tasks[i]!.crews) {
      adjustments.push({ taskId: task.id, suggestedCrews: task.crews,
        daysSaved: baseline.tasks[i]!.durationDays - simulated.tasks[i]!.durationDays })
    }
  })
  return {
    originalDurationDays: baseline.durationDays,
    simulatedDurationDays: simulated.durationDays,
    targetMet: simulated.durationDays <= targetDays,
    adjustments,
    schedule: simulated,
  }
}
