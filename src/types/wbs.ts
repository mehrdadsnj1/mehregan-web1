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
  | ({ kind: 'material' | 'tool'; perUnit?: boolean; notify: 'warehouseKeeper' } & MaterialAmount)
)

export type MasterWbsItem = {
  id: string
  parentId: string | null
  code: string
  name: string
} & (
  | { kind: 'group'; discipline: Discipline }
  | {
      kind: 'activity'
      unit: string
      specialty: string
      spaceTypes: SpaceType[]
      productivity: Productivity
      prerequisites: MasterWbsResourceRule[]
    }
)

export const disciplines = ['سازه', 'سفت‌کاری', 'نازک‌کاری', 'تأسیسات'] as const
export const spaceTypes = ['کل واحد', 'اتاق‌خواب', 'سرویس و حمام', 'پذیرایی', 'مشاعات'] as const
export const catalogUnits = [
  'مترمربع', 'مجموعه', 'مترطول', 'عدد', 'دستگاه', 'کیلوگرم', 'مترمکعب',
  'مورد', 'نوبت', 'نقطه عطف', 'روز', 'لیتر', 'واحد', 'ماه',
] as const
export type CatalogUnit = (typeof catalogUnits)[number]
// Existing libraries may also use these legacy units.
export const units = [...catalogUnits, 'تن', 'ست', 'مقطوع'] as const
export type Discipline = (typeof disciplines)[number]
export type SpaceType = (typeof spaceTypes)[number]
export type WbsActivity = Extract<MasterWbsItem, { kind: 'activity' }>
export type WbsChapter = Extract<MasterWbsItem, { kind: 'group' }>
export interface WbsLibrary {
  wbs: MasterWbsItem[]
  links: MasterWbsDependency[]
}
