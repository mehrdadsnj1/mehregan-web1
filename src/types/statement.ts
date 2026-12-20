import type { ReportApprovals } from './dailyReport'
import type { JalaliDate } from './project'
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
  measuredDate?: JalaliDate
  sheetNumber?: string
  remarks?: string
}

export type FinalStatement = {
  approval: Approval<'projectManager'>
  finalizedAtJalali?: JalaliDate
  deductionIds?: string[]
  deductionTotalRial?: number
  netPayableRial?: number
  remarks?: string
} & (
  | { source: 'virtual' | 'actual' }
  | { source: 'manual'; adjustment: StatementAmount }
)

export interface StatementDeduction {
  id: string
  projectId: string
  varianceDecisionId: string
  contractorId: string
  taskId: string
  amountRial: number
  confirmedBy: string
  confirmedRole: 'technicalOffice' | 'projectManager'
  confirmedAt: string
  remarks?: string
  lockedByStatementId?: string
}

export type ContractorStatement = {
  id: string
  revision?: number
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
