import { openSetup, publishProject } from '../src/services/projects'
import { syncCrews } from '../src/engines/boq'
import { beforeEach, describe, it, expect, vi } from 'vitest'
import { QueryClient } from '@tanstack/vue-query'
import { connectCache } from '../src/services'
import { inspect, resetDemoData, save, transaction } from '../src/services/mockDb'
import { projectId, date } from '../src/services/planning'
import {
  checkIn,
  checkOut,
  checkConsumption,
  receivePurchase,
  openWarehouse,
  warehouseAlerts,
} from '../src/services/warehouse'
import { createPurchase, referPurchase, saveOrder, openProcurement } from '../src/services/procurement'
import { openGantt, publishSchedule } from '../src/services/schedule'
import { createSnapshot, exportSnapshot, importSnapshot, restoreSnapshot } from '../src/services/backup'
import { estimateCost, purchaseRisk } from '../src/engines/procurementRules'
import type { Actor, RoleKey } from '../src/types/rbac'
import type { PurchaseDraft } from '../src/types/warehouse'

const actor = (role: RoleKey): Actor => ({ role, userId: role, projectId })
const keeper = actor('warehouseKeeper'),
  pm = actor('projectManager'),
  buyer = actor('procurement'),
  admin = actor('systemAdmin'),
  control = actor('projectControlManager')
const draft: PurchaseDraft = {
  itemId: 'glue',
  quantity: 45,
  priority: 'urgent',
  source: 'stock',
  taskId: '',
  requiredBy: '۱۴۰۵/۲/۱',
  notes: 'فوری',
}
const details = {
  vendorName: 'تأمین البرز',
  invoiceRef: 'F-29',
  expectedDelivery: date(3),
  unitPriceRial: 40000,
  notes: 'بار اول',
}
const stock = (id: string) => inspect().items.find((i) => i.id === id)!.onHand
const target = () => inspect().tasks.find((t) => t.wbsItemId === 'ceiling' && t.location.unitId === '3A')!
function issue() {
  const task = target()
  return {
    taskId: task.id,
    ...task.location,
    recipient: 'استاد کریمی',
    itemId: 'panel',
    quantity: 15,
    notes: 'سقف',
  }
}
beforeEach(resetDemoData)

describe('inventory documents and operational schedule', () => {
  it('unlocks only the matching task and unit after issuing the required amount', async () => {
    const task = target()
    const log = {
      id: 'log',
      location: task.location,
      taskId: task.id,
      materialsConsumed: task.requiredMaterials,
    }
    const check = () => checkConsumption(log, date(0))
    expect(await check()).toMatchObject({ blocked: true, itemIds: ['panel'] })
    checkIn(keeper, { itemId: 'panel', quantity: 2 })
    expect((await check()).blocked).toBe(true)
    const other = inspect().tasks.find((t) => t.wbsItemId === 'ceiling' && t.location.unitId === '3B')!
    checkOut(keeper, { ...issue(), ...other.location, taskId: other.id })
    expect((await check()).blocked).toBe(true)
    const before = stock('panel')
    const row = checkOut(keeper, issue())
    expect(row).toMatchObject({
      type: 'OUT',
      floorId: 'f3',
      unitId: '3A',
      recipient: 'استاد کریمی',
      warehouseKeeperId: keeper.userId,
      notes: 'سقف',
    })
    expect(stock('panel')).toBe(before - 15)
    expect((await check()).blocked).toBe(false)
    expect(openWarehouse(keeper).movements[0]?.target).toContain('طبقه ۳')
  })
  it('rejects invalid quantities, over-issue and mismatched or absent locations without a write', () => {
    const original = inspect()
    for (const quantity of [0, -1, NaN, Infinity, 85])
      expect(() => checkOut(keeper, { ...issue(), quantity })).toThrow()
    for (const patch of [
      { floorId: 'other' },
      { unitId: '1A' },
      { taskId: 'missing' },
      { recipient: '  ' },
      { itemId: 'invalid' },
    ])
      expect(() => checkOut(keeper, { ...issue(), ...patch })).toThrow()
    expect(() => checkIn(keeper, { itemId: 'panel', quantity: 0 })).toThrow()
    expect(inspect()).toStrictEqual(original)
  })
  it('uses decimal stock arithmetic and checks the latest balance on a repeated checkout', () => {
    checkIn(keeper, { itemId: 'glue', quantity: 0.3 })
    for (const quantity of [0.1, 0.2]) checkOut(keeper, { ...issue(), itemId: 'glue', quantity })
    expect(stock('glue')).toBe(0)
    expect(() => checkOut(keeper, { ...issue(), itemId: 'glue', quantity: 0.1 })).toThrow(/موجودی/)
  })
  it('uses published dates for material and tool windows and ignores later unissued changes', () => {
    const baseline = publishSchedule(control, openGantt(control).version)
    const tile = baseline.activities.find((t) => t.wbsItemId === 'tile' && t.location.unitId === '3A')!
    const start = baseline.tasks.find((t) => t.taskId === tile.id)!.startDate
    transaction((db) => {
      db.schedule.find((s) => s.taskId === tile.id)!.startDate = date(80)
      db.items.find((i) => i.id === 'laser')!.onHand = 0
    })
    const { shortages, stock } = warehouseAlerts()
    expect(shortages).toContainEqual(
      expect.objectContaining({
        taskId: tile.id,
        daysUntilStart: 15,
        neededBy: start,
        itemId: 'ceramic',
        missing: 26.1,
      }),
    )
    expect(shortages.some((r) => r.kind === 'tool' && r.daysUntilStart <= 2)).toBe(true)
    expect(stock).toContainEqual(expect.objectContaining({ itemId: 'glue', kind: 'outOfStock' }))
    checkOut(keeper, { ...issue(), ...tile.location, taskId: tile.id, itemId: 'ceramic', quantity: 2 })
    expect(openWarehouse(keeper).shortages.find((a) => a.taskId === tile.id)?.missing).toBe(26.1)
    checkIn(keeper, { itemId: 'ceramic', quantity: 26.1 })
    expect(openWarehouse(keeper).shortages.some((a) => a.taskId === tile.id)).toBe(false)
  })
  it('displays threshold and empty alerts without a schedule', () => {
    transaction((db) => {
      db.schedule = []
      db.items.find((i) => i.id === 'laser')!.onHand = 1
    })
    const data = openWarehouse(keeper)
    expect(data.shortages).toHaveLength(0)
    expect(data.stock.map((a) => a.itemId)).toEqual(['glue', 'laser'])
    expect(data.stock[0]!.active).toContainEqual({ code: 'PR-001', status: 'در انتظار تأیید' })
  })
})

describe('request and receipt lifecycle', () => {
  it('shows active codes, advances in order, and atomically posts a single receipt on repeated delivery', () => {
    const w = () => openWarehouse(keeper)
    const active = () => w().stock.find((a) => a.itemId === 'glue')?.active[0]
    const p = createPurchase(keeper, draft)
    expect(p).toMatchObject({ status: 'requested', source: 'stock', requiredBy: '1405/2/1', code: 'PR-005' })
    expect(active()).toEqual({ code: p.code, status: 'در انتظار تأیید' })
    expect(() => saveOrder(buyer, p.id, details, true)).toThrow()
    expect(() => referPurchase(pm, p.id, keeper.userId)).toThrow()
    expect(referPurchase(pm, p.id, buyer.userId)).toMatchObject({
      status: 'referred',
      approval: { role: pm.role, userId: pm.userId },
    })
    expect(active()?.status).toBe('در حال خرید')
    expect(() => referPurchase(pm, p.id, buyer.userId)).toThrow()
    expect(() => receivePurchase(keeper, p.id)).toThrow()
    expect(saveOrder(buyer, p.id, details)).toMatchObject({ ...details, status: 'referred' })
    expect(() => saveOrder(buyer, p.id, { ...details, invoiceRef: '' }, true)).toThrow()
    expect(saveOrder(buyer, p.id, details, true)).toMatchObject({ ...details, status: 'sent' })
    expect(active()?.status).toBe('در راه کارگاه')
    expect(w().sent.map((r) => r.value)).toEqual([p.id, 'p3'])
    expect(() => saveOrder(buyer, p.id, details, true)).toThrow()
    const ids = receivePurchase(keeper, p.id, 'تحویل کامل')
    expect(receivePurchase(keeper, p.id)).toEqual(ids)
    expect(stock('glue')).toBe(45)
    expect(inspect().transactions.filter((t) => t.type === 'IN' && t.purchaseRequestId === p.id)).toEqual([
      expect.objectContaining({
        id: ids[0],
        itemId: 'glue',
        notes: 'تحویل کامل',
        quantity: { value: 45, unit: 'کیلوگرم' },
      }),
    ])
    expect(inspect().purchases.at(-1)).toMatchObject({ status: 'received', receiptTransactionIds: ids })
    expect(w().sent.map((r) => r.value)).toEqual(['p3'])
    expect(w().stock).toHaveLength(0)
  })
  it('associates a schedule request with its own task and the matching item', () => {
    const row = openWarehouse(keeper).shortages[0]!
    const request = createPurchase(keeper, {
      ...draft,
      source: 'schedule',
      itemId: row.itemId,
      taskId: row.taskId,
      quantity: row.missing,
    })
    const active = openWarehouse(keeper).shortages.filter((a) =>
      a.active.some((p) => p.code === request.code),
    )
    expect(active.map((a) => a.taskId)).toEqual([row.taskId])
    expect(() => createPurchase(keeper, { ...draft, source: 'schedule' })).toThrow()
    expect(() => createPurchase(keeper, { ...draft, quantity: NaN })).toThrow()
    expect(() => createPurchase(keeper, { ...draft, requiredBy: '۱۴۰۵/۱۳/۱' })).toThrow()
    expect(purchaseRisk(request, date(0), date(0))).toBe('مانع اجرا')
    expect(estimateCost(2.5, 35)).toBe(88)
  })
  it('rolls back every line if one fails and handles valid multi-item receipts exactly once', () => {
    transaction((db) =>
      db.purchases[2]!.items.push({ itemId: 'glue', quantity: { unit: 'نادرست', value: 60 } }),
    )
    const original = inspect()
    expect(() => receivePurchase(keeper, 'p3')).toThrow()
    expect(inspect()).toStrictEqual(original)
    transaction((db) => (db.purchases[2]!.items[1]!.quantity.unit = 'کیلوگرم'))
    const ids = receivePurchase(keeper, 'p3')
    expect(ids).toHaveLength(2)
    expect(receivePurchase(keeper, 'p3')).toEqual(ids)
    expect(stock('panel')).toBe(204)
    expect(stock('glue')).toBe(60)
  })
  it('retains the in-transit order and original stock after a failed storage commit', () => {
    const before = inspect()
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('full')
      },
    })
    try {
      expect(() => receivePurchase(keeper, 'p3')).toThrow()
      expect(inspect()).toStrictEqual(before)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('permissions, persistence and updates', () => {
  it('enforces separation of duties and rejects spoofed actors and disabled modules', () => {
    const before = inspect()
    for (const action of [
      () => checkOut(pm, issue()),
      () => checkIn(buyer, { itemId: 'glue', quantity: 1 }),
      () => createPurchase(pm, draft),
      () => referPurchase(keeper, 'p1', buyer.userId),
      () => saveOrder(keeper, 'p2', details, true),
      () => receivePurchase(buyer, 'p3'),
      () => receivePurchase(pm, 'p3'),
      () => openWarehouse(buyer),
      () => openProcurement(control),
      () => createPurchase({ ...keeper, userId: buyer.userId }, draft),
      () => openWarehouse({ ...keeper, projectId: 'elsewhere' }),
    ])
      expect(action).toThrow()
    expect(inspect()).toStrictEqual(before)
    transaction((db) => db.disabledModules.push('procurement'))
    expect(openWarehouse(keeper).sent).toEqual([])
    expect(() => receivePurchase(keeper, 'p3')).toThrow()
    expect(() => createPurchase(keeper, draft)).toThrow()
    transaction((db) => (db.disabledModules = ['warehouse']))
    expect(() => receivePurchase(keeper, 'p3')).toThrow()
    expect(() => checkOut(keeper, issue())).toThrow()
  })
  it('keeps orders and movements in their own project and checks membership again at commit', () => {
    transaction((db) => {
      const foreign = 'elsewhere'
      db.projects.push({ ...db.projects[0]!, id: foreign })
      db.purchases.push({ ...db.purchases[2]!, id: 'foreign-order', projectId: foreign })
      db.items.push({ ...db.items[0]!, id: 'foreign-item', projectId: foreign })
    })
    expect(openWarehouse(keeper).sent.map((s) => s.value)).toEqual(['p3'])
    expect(openProcurement(buyer).requests).toHaveLength(4)
    expect(() => receivePurchase(keeper, 'foreign-order')).toThrow()
    expect(() => checkIn(keeper, { itemId: 'foreign-item', quantity: 1 })).toThrow()
    transaction((db) => (db.members = db.members.filter((m) => m.userId !== keeper.userId)))
    expect(() => receivePurchase(keeper, 'p3')).toThrow()
  })
  it('starts a new wizard project with its own empty balances and no shared documents', async () => {
    const { draft: project, context, version } = openSetup(pm, true)
    project.name = 'آفتاب'
    project.code = 'P-20'
    project.startDate = date(0)
    const type = project.unitTypes[0]!
    project.boq.push({
      unitTypeId: type.id,
      spaceId: type.spaces[1]!.id,
      wbsItemId: 'wall',
      quantity: { value: 40, unit: 'مترمربع' },
    })
    syncCrews(project, context.wbs)
    const id = await publishProject(pm, project, true, version)
    const warehouse = openWarehouse({ ...pm, projectId: id })
    expect(warehouse.items).toHaveLength(7)
    expect(warehouse.stock).toHaveLength(7)
    expect(warehouse.movements).toEqual([])
    expect(warehouse.sent).toEqual([])
    expect(stock('panel')).toBe(84)
  })
  it('rejects broken warehouse receipt references in backups before writing any data', async () => {
    const snapshot = await createSnapshot(admin, ['warehouse'])
    const received = snapshot.data.purchases!.find((p) => p.status === 'received')!
    received.receiptTransactionIds[0] = 'missing'
    const before = inspect()
    await expect(restoreSnapshot(admin, snapshot, ['warehouse'])).rejects.toThrow()
    expect(inspect()).toStrictEqual(before)
  })
  it('blocks generic saves without affecting reset or selective warehouse JSON restore', async () => {
    for (const domain of ['items', 'transactions', 'purchases'] as const) {
      // @ts-expect-error Protected domains are also rejected at runtime.
      await expect(save(domain, [])).rejects.toThrow()
    }
    const ids = receivePurchase(keeper, 'p3')
    checkOut(keeper, issue())
    const snapshot = await createSnapshot(admin, ['warehouse'])
    const uploaded = await importSnapshot(admin, await exportSnapshot(admin, snapshot))
    await resetDemoData()
    expect(stock('panel')).toBe(84)
    transaction((db) => (db.projects[0]!.name = 'بعد از بازنشانی'))
    await restoreSnapshot(admin, uploaded, ['warehouse'])
    expect(stock('panel')).toBe(189)
    expect(receivePurchase(keeper, 'p3')).toEqual(ids)
    expect(inspect().projects[0]!.name).toBe('بعد از بازنشانی')
    expect(inspect().transactions.at(-1)).toMatchObject({ recipient: issue().recipient, floorId: 'f3' })
  })
  it('migrates older snapshots and preserves delivered receipts', async () => {
    const old = await createSnapshot(admin, ['warehouse'])
    for (const p of old.data.purchases!) {
      delete p.priority
      delete p.code
      delete p.source
    }
    for (const t of old.data.transactions!) delete t.documentNumber
    await restoreSnapshot(admin, old, ['warehouse'])
    expect(openProcurement(pm).requests[0]?.code).toBe('PR-۰۰۴')
    expect(openWarehouse(keeper).movements.every((t) => t.documentNumber)).toBe(true)
    expect(receivePurchase(keeper, 'p4')).toEqual(['in-block'])
  })
  it('invalidates both views and alerts and refreshes raw domains only after a successful commit', () => {
    const cache = new QueryClient()
    const stop = connectCache(cache)
    const invalidate = vi.spyOn(cache, 'invalidateQueries')
    try {
      expect(() => receivePurchase(pm, 'p3')).toThrow()
      expect(invalidate).not.toHaveBeenCalled()
      receivePurchase(keeper, 'p3')
      for (const key of ['warehouse', 'procurement', 'warehouseAlerts'])
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['mehregan', key] })
      for (const key of ['items', 'transactions', 'purchases'] as const)
        expect(cache.getQueryData(['mehregan', key])).toEqual(inspect()[key])
    } finally {
      stop()
      cache.clear()
    }
  })
})

it('upgrades a version 2 local database without changing stock, receipts or revoked access', async () => {
  const legacy = inspect()
  legacy.setupVersion = 2
  legacy.projects.push({ ...legacy.projects[0]!, id: 'unstocked' })
  legacy.roles.find((r) => r.id === keeper.role)!.permissionIds = []
  for (const p of legacy.purchases) delete p.code
  for (const t of legacy.transactions) delete t.documentNumber
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(legacy) })
  try {
    vi.resetModules()
    const { inspect: load } = await import('../src/services/mockDb')
    const db = load()
    expect(db.setupVersion).toBe(7)
    expect(db.purchases[3]).toMatchObject({ code: 'PR-004', receiptTransactionIds: ['in-block'] })
    expect(db.transactions[0]!.documentNumber).toBe('IN-001')
    expect(db.items.filter((i) => i.projectId === projectId)).toEqual(legacy.items)
    expect(db.items.filter((i) => i.projectId === 'unstocked').map((i) => i.onHand)).toEqual(Array(7).fill(0))
    expect(db.roles.find((r) => r.id === keeper.role)!.permissionIds).toEqual([])
  } finally {
    vi.unstubAllGlobals()
  }
})
