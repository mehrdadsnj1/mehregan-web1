import type { JalaliDate } from './project'
import type { Approval } from './rbac'
import type { MaterialAmount } from './wbs'

export interface InventoryItem {
  id: string
  projectId: string
  kind: 'material' | 'tool'
  name: string
  unit: string
  onHand: number
  reorderThreshold: number
  leadTimeDays: number
}

export type WarehouseTransaction = MaterialAmount & {
  id: string
  projectId: string
  date: JalaliDate
  warehouseKeeperId: string
  documentNumber?: string
  notes?: string
} & (
    | { type: 'IN'; purchaseRequestId?: string }
    | { type: 'OUT'; unitId: string; taskId: string; floorId?: string; recipient?: string }
  )

export type WarehouseAlert = { projectId: string; itemId: string } & (
  | { kind: 'prerequisite'; taskId: string; neededBy: JalaliDate; leadTimeDays: number }
  | { kind: 'lowStock' | 'outOfStock'; reorderRequested: boolean | null }
)

export type PurchaseSource = 'schedule' | 'stock' | 'manual'
export type Priority = 'normal' | 'urgent'

export interface PurchaseDraft {
  itemId: string
  quantity: number
  source: PurchaseSource
  priority: Priority
  requiredBy: string
  taskId: string
  notes: string
}

export interface CommercialDetails {
  vendorName: string
  invoiceRef: string
  unitPriceRial: number
  expectedDelivery: string
  notes: string
}

interface ProcurementReferral {
  vendorName?: string
  invoiceRef?: string
  unitPriceRial?: number
  expectedDelivery?: JalaliDate
  approval: Approval<'projectManager'>
  procurementUserId: string
}

type PurchaseOrder = ProcurementReferral & {
  vendorName: string
  sentAt: string
} & ({ invoiceRef: string } | { proformaInvoiceUrl: string })

export type PurchaseRequest = {
  revision?: number
  id: string
  projectId: string
  code?: string
  source?: PurchaseSource
  priority?: Priority
  requiredBy?: JalaliDate
  taskId?: string
  notes?: string
  requestedBy: string
  requestedAt: string
  items: [MaterialAmount, ...MaterialAmount[]]
} & (
  | { status: 'requested' }
  | ({ status: 'referred' } & ProcurementReferral)
  | ({ status: 'sent' } & PurchaseOrder)
  | ({ status: 'received'; receiptTransactionIds: [string, ...string[]] } & PurchaseOrder)
)

export type MaterialVariance = {
  projectId: string
  taskId: string
  unitId: string
  itemId: string
  period: 'weekly' | 'monthly'
  from: JalaliDate
  to: JalaliDate
  unit: string
  issued: number
  reported: number
  reviewedBy?: string
} & (
  | { completed: false; decision: 'pending' | 'inProgress' }
  | { completed: true; decision: 'pending' | 'allowedWaste' | 'investigate' }
)

export const decisionLabels = {
  allowedWaste: 'تأیید به‌عنوان پرت مجاز',
  returnToWarehouse: 'الزام عودت مازاد به انبار',
  deductFromStatement: 'کسر از صورت‌وضعیت پیمانکار',
} as const

export interface VarianceDecision {
  id: string
  projectId: string
  floorId: string
  unitId: string
  spaceId: string
  taskId: string
  contractorId: string
  itemId: string
  unit: string
  issued: number
  reported: number
  variance: number
  variancePercent: number | null
  threshold: number
  through: JalaliDate
  decision: keyof typeof decisionLabels
  explanation: string
  approval: Approval<'projectManager'>
}
