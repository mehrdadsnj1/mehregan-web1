import { uuid } from '../utils/crypto'
import { hasOwn } from '../utils/browser'
import type { Actor } from '../types/rbac'
import type { CommercialDetails, PurchaseDraft, PurchaseRequest } from '../types/warehouse'
import {
  estimateCost,
  purchaseDate,
  purchaseRisk,
  requireStage,
  serial,
  sourceLabels,
  stageOf,
} from '../engines/procurementRules'
import { inspect, transaction, type Database } from './mockDb'
import { canSupply, getItem, getRequest, getTask, requireSupply, supplyChoices } from './supply'
import { fa } from '../utils/persian'

function buyers(db: Database, projectId: string) {
  return db.members
    .filter(
      (m) =>
        m.projectId === projectId &&
        m.roleIds.some((role) => canSupply(db, { projectId, userId: m.userId, role }, 'procurement.update')),
    )
    .map((m) => ({ value: m.userId, label: db.users.find((u) => u.id === m.userId)!.fullName }))
}

export function openProcurement(actor: Actor) {
  const db = inspect()
  requireSupply(db, actor, 'procurement.read')
  const choices = supplyChoices(db, actor)
  const userName = (id: string) => db.users.find((u) => u.id === id)?.fullName ?? id
  const requests = db.purchases
    .filter((p) => p.projectId === actor.projectId)
    .reverse()
    .map((p) => {
      const task = choices.tasks.find((t) => t.value === p.taskId)
      const title = p.items
        .map((i) => choices.items.find((item) => item.value === i.itemId)?.name ?? i.itemId)
        .join('، ')
      const quantity = p.items.map((i) => fa(i.quantity.value) + ' ' + i.quantity.unit).join('، ')
      const receipts =
        p.status === 'received'
          ? p.receiptTransactionIds.map(
              (id) =>
                db.transactions.find((t) => t.id === id && t.projectId === actor.projectId)?.documentNumber ??
                id,
            )
          : []
      return {
        id: p.id,
        request: p,
        code: fa(p.code!),
        stage: stageOf(p),
        source: sourceLabels[p.source ?? 'manual'],
        title: fa(title),
        quantity,
        task: task?.label,
        risk: purchaseRisk(p, db.today, task?.start),
        requester: userName(p.requestedBy),
        approver: 'approval' in p ? userName(p.approval.userId) : '',
        buyer: 'procurementUserId' in p ? userName(p.procurementUserId) : '',
        receipts,
        vendor: 'vendorName' in p ? (p.vendorName ?? '') : '',
      }
    })
  return { choices, requests, buyers: buyers(db, actor.projectId) }
}
export type ProcurementData = ReturnType<typeof openProcurement>
export type PurchaseRow = ProcurementData['requests'][number]

export function createPurchase(actor: Actor, draft: PurchaseDraft) {
  return transaction((db) => {
    requireSupply(db, actor, 'procurement.create')
    const item = getItem(db, actor, draft.itemId)
    if (!Number.isFinite(draft.quantity) || draft.quantity <= 0)
      throw new Error('مقدار درخواست باید مثبت باشد.')
    if (!hasOwn(sourceLabels, draft.source) || !['normal', 'urgent'].includes(draft.priority))
      throw new Error('منشأ یا اولویت درخواست معتبر نیست.')
    if (draft.taskId || draft.source === 'schedule') getTask(db, actor, draft.taskId)
    const request: PurchaseRequest = {
      id: uuid(),
      code: serial('PR', db.purchases.length + 1),
      projectId: actor.projectId,
      requestedBy: actor.userId,
      requestedAt: new Date().toISOString(),
      status: 'requested',
      source: draft.source,
      priority: draft.priority,
      requiredBy: purchaseDate(draft.requiredBy),
      ...(draft.taskId && { taskId: draft.taskId }),
      ...(draft.notes.trim() && { notes: draft.notes.trim() }),
      items: [{ itemId: item.id, quantity: { value: draft.quantity, unit: item.unit } }],
    }
    db.purchases.push(request)
    return request
  })
}
export function referPurchase(actor: Actor, id: string, procurementUserId: string) {
  return transaction((db) => {
    requireSupply(db, actor, 'procurement.approve')
    if (actor.role !== 'projectManager') throw new Error('تأیید مدیر پروژه لازم است.')
    const request = getRequest(db, actor, id)
    requireStage(request, 'requested')
    if (!buyers(db, actor.projectId).some((b) => b.value === procurementUserId))
      throw new Error('کارشناس بازرگانی معتبر انتخاب کنید.')
    const approval = {
      role: actor.role,
      userId: actor.userId,
      signedAt: new Date().toISOString(),
      signatureUrl:
        db.users.find((u) => u.id === actor.userId)?.signatureUrl || '/demo/signatures/' + actor.userId,
    } as const
    const next: PurchaseRequest = { ...request, status: 'referred', approval, procurementUserId }
    db.purchases[db.purchases.indexOf(request)] = next
    return next
  })
}
export function saveOrder(actor: Actor, id: string, details: CommercialDetails, dispatch = false) {
  return transaction((db) => {
    requireSupply(db, actor, 'procurement.update')
    const request = getRequest(db, actor, id)
    requireStage(request, 'referred')
    if (request.procurementUserId !== actor.userId) throw new Error('این درخواست به شما ارجاع نشده است.')
    const vendorName = details.vendorName.trim(),
      invoiceRef = details.invoiceRef.trim()
    if (dispatch && (!vendorName || !invoiceRef))
      throw new Error('نام تأمین‌کننده و شماره فاکتور یا رهگیری را وارد کنید.')
    estimateCost(request.items[0].quantity.value, details.unitPriceRial)
    const updated = {
      ...request,
      vendorName,
      invoiceRef,
      unitPriceRial: details.unitPriceRial,
      notes: details.notes.trim(),
    }
    if (details.expectedDelivery.trim()) updated.expectedDelivery = purchaseDate(details.expectedDelivery)
    else delete updated.expectedDelivery
    const next: PurchaseRequest = dispatch
      ? { ...updated, status: 'sent', sentAt: new Date().toISOString() }
      : updated
    db.purchases[db.purchases.indexOf(request)] = next
    return next
  })
}
