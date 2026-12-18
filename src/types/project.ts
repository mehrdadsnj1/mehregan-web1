import type { Approval } from './rbac'
import type { DependencyType, MaterialAmount, Quantity } from './wbs'

export type JalaliDate = `${number}/${number}/${number}`
export type ExecutionMode = 'serial' | 'parallel'

export interface Project {
  id: string
  name: string
  startDate: JalaliDate
  targetDurationDays?: number
  unitTypes: UnitType[]
  floorGroups: FloorGroup[]
  boq: BoqLine[]
}

export interface UnitType {
  id: string
  name: string
  kind: 'private' | 'common'
  copiedFromId?: string
  spaces: UnitSpace[]
}

export interface UnitSpace {
  id: string
  name: string
  number: number
  wbsItemIds: string[]
}

export interface BoqLine {
  unitTypeId: string
  spaceId: string
  wbsItemId: string
  quantity: Quantity
}

export interface FloorGroup {
  id: string
  floorMode: ExecutionMode
  unitMode: ExecutionMode
  unitsPerFloor: { unitTypeId: string; count: number }[]
  floors: Floor[]
}

export interface Floor {
  id: string
  number: number
  units: { id: string; unitTypeId: string; label: string }[]
}

export interface TaskLocation {
  floorId: string
  unitId: string
  spaceId: string
}

export type ProjectTask = {
  id: string
  projectId: string
  name: string
  location: TaskLocation
  volume: Quantity
  dailyRate: number
  crews: number
  maxCrews: number
  contractorId?: string
  crewId?: string
  spaceReady: boolean
  availableFrom?: JalaliDate
  progressPercent: number
  requiredMaterials: MaterialAmount[]
} & (
  | { source: 'wbs'; wbsItemId: string }
  | { source: 'manual'; wbsItemId?: never }
)

export interface TaskDependency {
  predecessorTaskId: string
  successorTaskId: string
  type: DependencyType
  lagDays: number
  source: 'wbs' | 'manual' | 'crewContinuity' | 'layout'
}

export interface ScheduledTask {
  taskId: string
  startDate: JalaliDate
  finishDate: JalaliDate
  durationDays: number
  isCritical: boolean
}

export interface CrewRecommendation {
  taskId: string
  suggestedCrews: number
  daysSaved: number
}

export interface ScheduleBaseline {
  id: string
  projectId: string
  tasks: ScheduledTask[]
  dependencies: TaskDependency[]
  durationDays: number
  approval: Approval<'projectControlManager'>
  issuedAt: string
}
