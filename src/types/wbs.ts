export interface Quantity {
  value: number
  unit: string
}

export interface MaterialAmount {
  itemId: string
  quantity: Quantity
}

export interface CrewMember {
  trade: string
  count: number
}

export interface Productivity {
  averageDailyRate: number
  minimumDailyRate: number
  baseCrew: CrewMember[]
}

export type DependencyType = 'FS' | 'SS' | 'FF'

export interface MasterWbsDependency {
  predecessorId: string
  successorId: string
  type: DependencyType
  lagDays: number
}

export type MasterWbsResourceRule = { leadTimeDays: number } & (
  | { kind: 'activity'; predecessorId: string }
  | { kind: 'labor'; trade: string; notify: 'projectManager' }
  | ({ kind: 'material' | 'tool'; notify: 'warehouseKeeper' } & MaterialAmount)
)

export type MasterWbsItem = {
  id: string
  parentId: string | null
  code: string
  name: string
} & (
  | { kind: 'group' }
  | {
      kind: 'activity'
      unit: string
      productivity: Productivity
      prerequisites: MasterWbsResourceRule[]
    }
)
