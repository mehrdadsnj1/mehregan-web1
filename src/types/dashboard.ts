import type { JalaliDate, Project, ProjectTask, ScheduledTask } from './project'
import type { Actor } from './rbac'
import type { DailyReport } from './dailyReport'
import type { ContractorStatement, StatementDeduction } from './statement'
import type { InventoryItem, PurchaseRequest, WarehouseTransaction } from './warehouse'

export interface DashboardTask {
  task: ProjectTask
  timing: ScheduledTask & { totalFloat?: number }
}

export interface DashboardInput {
  project: Project
  today: JalaliDate
  schedule: DashboardTask[] | null
  warehouse: {
    shortages: {
      taskId: string
      itemId: string
      resource: string
      activity: string
      place: string
      unit: string
      missing: number
      neededBy: JalaliDate
    }[]
    stock: InventoryItem[]
    movements: WarehouseTransaction[]
  } | null
  reports: DailyReport[] | null
  reviews: {
    variances: { id: string; material: string; activity: string; place: string; to: JalaliDate }[]
    reviewer: Actor | null
  } | null
  purchases: { request: PurchaseRequest; title: string; risk: string }[] | null
  billing: {
    statements: ContractorStatement[]
    deductions: StatementDeduction[]
    contractors: Map<string, string>
    unpricedDeductions: number
  } | null
  itemNames: Map<string, string>
}

export type ActionKind = 'shortage' | 'stock' | 'purchase' | 'variance' | 'report' | 'statement'
export interface DashboardAction {
  kind: ActionKind
  title: string
  detail: string
  priority: 'urgent' | 'attention' | 'normal'
  time: number
  to: {
    name: 'warehouse' | 'purchases' | 'reviews' | 'statements'
    query: Record<string, string>
  }
}

export interface DashboardEvent {
  id: string
  kind: 'movement' | 'purchase' | 'report' | 'statement'
  title: string
  date: string
  time: number
}
