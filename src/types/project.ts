import type { RoleId } from './rbac'
import type { DependencyType, MaterialAmount, Quantity, SpaceType } from './wbs'

export const setupVersion = 8
export type JalaliDate = `${number}/${number}/${number}`
export type ExecutionMode = 'serial' | 'parallel'

export interface ExecutionConfig {
  crewContinuity: boolean
  maxCrews: number
  specialties: { specialty: string; crews: number; maxCrews: number }[]
}

export interface Project {
  setupMode?: 'legacy' | 'catalog_v2'
  catalogReleaseId?: string
  id: string
  name: string
  startDate: JalaliDate
  startISO?: string
  code?: string
  location?: string
  description?: string
  execution?: ExecutionConfig
  targetDurationDays?: number
  scheduleRevision?: number
  baseline?: ScheduleBaseline
  unitTypes: UnitType[]
  floorGroups: FloorGroup[]
  boq: BoqLine[]
  selectionHash?: string
  matrixRevision?: number
  boqOverrides?: BoqOverride[]
}

export interface UnitType {
  id: string
  name: string
  kind: 'private' | 'common'
  copiedFromId?: string
  area?: number
  spaces: UnitSpace[]
}

export interface FloorTypeSpace {
  id: string
  name: string
  sortOrder: number
}

export interface SpaceActivitySelection {
  floorTypeId: string
  spaceId: string
  wbsActivityId: string
}

export interface UnitSpace extends Pick<FloorTypeSpace, 'id' | 'name'> {
  sortOrder?: number
  type?: SpaceType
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
  overlapDays?: number
  unitMode: ExecutionMode
  unitsPerFloor: { unitTypeId: string; count: number }[]
  floors: Floor[]
}

export interface Floor {
  id: string
  label?: string
  number: number
  units: { id: string; unitTypeId: string; label: string }[]
}

export interface TaskLocation {
  floorId: string
  unitId: string
  spaceId: string
}

export interface BoqOverride extends TaskLocation {
  wbsItemId: string
  quantity: Quantity
}

export type ProjectTask = {
  id: string
  projectId: string
  name: string
  location: TaskLocation
  spaceName?: string
  volume: Quantity & { exactValue?: string }
  exactDailyRate?: string
  isMilestone?: boolean
  durationMode?: import('./catalog').DurationMode
  catalogWbsCode?: string
  lbsNodeId?: string
  manualDurationDays?: number
  crews: number
  maxCrews: number
  crewOverride?: boolean
  startOffset?: number
  durationOverride?: number
  removedPredecessors?: string[]
  contractorId?: string
  crewId?: string
  spaceReady: boolean
  availableFrom?: JalaliDate
  progressPercent: number
  status?: 'in_progress' | 'completed'
  approvedQuantity?: number
  appliedReportIds?: string[]
  requiredMaterials: MaterialAmount[]
} & (
  | { source: 'wbs'; wbsItemId: string; dailyRate: number }
  | { source: 'wbs'; wbsItemId?: never; catalogWbsCode: string; dailyRate: number | null }
  | { source: 'manual'; wbsItemId?: never; dailyRate: number }
)

export interface TaskDependency {
  predecessorTaskId: string
  successorTaskId: string
  type: DependencyType
  lagDays: number
  source: 'wbs' | 'manual' | 'crewContinuity' | 'layout' | 'capacity'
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
  version: number
  revision: number
  activities: ProjectTask[]
  approval: { role: RoleId; userId: string; signedAt: string; signatureUrl?: string }
  issuedAt: string
}
