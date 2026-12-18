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
} & (
  | { type: 'IN'; purchaseRequestId?: string }
  | { type: 'OUT'; unitId: string; taskId: string }
)

export type WarehouseAlert = { projectId: string; itemId: string } & (
  | { kind: 'prerequisite'; taskId: string; neededBy: JalaliDate; leadTimeDays: number }
  | { kind: 'lowStock' | 'outOfStock'; reorderRequested: boolean | null }
)

interface ProcurementReferral {
  approval: Approval<'projectManager'>
  procurementUserId: string
}

interface PurchaseOrder extends ProcurementReferral {
  vendorName: string
  proformaInvoiceUrl: string
  sentAt: string
}

export type PurchaseRequest = {
  id: string
  projectId: string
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
