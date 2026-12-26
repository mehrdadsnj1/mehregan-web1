import type { JalaliDate, TaskLocation } from './project'
import type { Approval } from './rbac'
import type { MaterialAmount, Quantity } from './wbs'

export interface DailyWorkOrder {
  projectId: string
  supervisorId: string
  date: JalaliDate
  taskIds: string[]
}

export type WorkerAttendance = {
  workerId: string
  name: string
  arrivalTime: string
  departureTime: string
} & (
  | { leftEarly: true; reason: string }
  | { leftEarly: false; reason?: never }
)

export interface WorkerActivity {
  workerId: string
  description: string
  location: TaskLocation
  quantity: Quantity
}

export const taskStatusLabels = {
  started: 'شروع',
  inProgress: 'در حال اجرا',
  completed: 'تکمیل',
} as const

export interface DailyTaskLog {
  id: string
  taskId: string
  source: 'workOrder' | 'extra'
  wbsItemId?: string
  title?: string
  justification?: string
  notes?: string
  trade: string
  contractorId: string
  contractorName: string
  workerCount: number
  hoursWorked: number
  description: string
  location: TaskLocation
  quantity: Quantity
  status: keyof typeof taskStatusLabels
  materialsConsumed: MaterialAmount[]
}

export interface DailyReportMedia {
  id: string
  imageUrl: string
  caption: string
  location: TaskLocation
  taskId?: string
}

type Submission = Approval<'siteSupervisor'>
type FieldApproval = Approval<'executiveManager'> & { remark?: string }
type FinalApproval = Approval<'projectControlManager'> & { remark?: string }
export type ReportApprovals = readonly [Submission, FieldApproval, FinalApproval]
export interface ReportReturn {
  revision: number
  approvals: readonly [Submission] | readonly [Submission, FieldApproval]
  returnedBy: FieldApproval | FinalApproval
  remarks: string
}

export type ReportReview =
  | { status: 'draft'; approvals: readonly [] }
  | { status: 'returned'; approvals: readonly []; remarks: string }
  | { status: 'submitted'; approvals: readonly [Submission] }
  | { status: 'fieldApproved'; approvals: readonly [Submission, FieldApproval] }
  | { status: 'approved'; approvals: ReportApprovals }

export interface DailyReport {
  id: string
  projectId: string
  supervisorId?: string
  revision?: number
  returns?: ReportReturn[]
  projectName: string
  date: JalaliDate
  dayOfWeek: string
  engineerIds: string[]
  attendance: WorkerAttendance[]
  workerActivities: WorkerActivity[]
  taskLogs: DailyTaskLog[]
  visits: string[]
  meetings: string[]
  warehouseTransactionIds: string[]
  issues: { none: true } | { none: false; items: [string, ...string[]] }
  media: DailyReportMedia[]
  review: ReportReview
}
