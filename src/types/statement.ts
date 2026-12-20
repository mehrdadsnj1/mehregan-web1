import type { ReportApprovals } from './dailyReport'
import type { Approval } from './rbac'
import type { Quantity } from './wbs'

export interface Contractor {
  id: string
  name: string
  trade: string
  phone?: string
}

export interface StatementAmount {
  volume: Quantity
  amountRial: number | null
}

export interface VirtualStatement extends StatementAmount {
  reportId: string
  taskLogId: string
  taskStatus: 'completed'
  approvals: ReportApprovals
  issuedAt: string
}

export interface ActualStatement extends StatementAmount {
  asBuiltDrawingUrl: string
  approval: Approval<'technicalOffice'>
}

export type FinalStatement = {
  approval: Approval<'projectManager'>
} & (
  | { source: 'virtual' | 'actual' }
  | { source: 'manual'; adjustment: StatementAmount }
)

export type ContractorStatement = {
  id: string
  unitPriceRial?: number | null
  projectId: string
  contractorId: string
  taskId: string
  virtual: VirtualStatement
} & (
  | { status: 'virtual'; actual?: never; final?: never }
  | { status: 'actual'; actual: ActualStatement; final?: never }
  | { status: 'finalApproved'; actual: ActualStatement; final: FinalStatement }
)
