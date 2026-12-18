import { describe, expect, it } from 'vitest'
import type { JalaliDate } from '../../types/project'
import type { InventoryItem, WarehouseTransaction } from '../../types/warehouse'
import type { MasterWbsResourceRule } from '../../types/wbs'
import { auditMaterialVariance, lowStockAlerts, prerequisiteAlerts, validateCheckout } from '../warehouseRules'

const location = { floorId: 'f', unitId: 'u', spaceId: 's' }
const date = '1404/1/10'
const material = (value: number, itemId = 'cement', unit = 'kg') => ({ itemId, quantity: { value, unit } })
const task = { id: 't', projectId: 'p', location, requiredMaterials: [material(100)] }
const log = (value: number, id = 'log') => ({ id, taskId: 't', location, materialsConsumed: [material(value)] })
const issue = (value: number, id = 'issue', itemId = 'cement') => ({
  type: 'OUT' as const, id, date, projectId: 'p', warehouseKeeperId: 'w',
  taskId: 't', unitId: 'u', ...material(value, itemId),
}) satisfies WarehouseTransaction
const ledger = (transactions: WarehouseTransaction[] = []) => ({ task, transactions, reports: [] })
const report = (value: number, on: JalaliDate = date) => ({ projectId: 'p', date: on, taskLogs: [log(value, 'old')] })

describe('checkout lock', () => {
  it('requires an allocation even when the supervisor omits consumption', () => {
    const current = { ...log(0), materialsConsumed: [] }
    expect(validateCheckout(ledger(), current, date)).toEqual({
      blocked: true, reason: 'منابع مصرفی از انبار خروج نشده است', itemIds: ['cement'],
    })
    expect(validateCheckout({ ...ledger(), task: { ...task, requiredMaterials: [] } }, current, date).blocked).toBe(false)
  })

  it('ignores receipts, zero issues, other allocations and future issues', () => {
    const data = ledger([
      { ...issue(20), type: 'IN' }, issue(0), { ...issue(10), taskId: 'other' },
      { ...issue(10), projectId: 'other' }, { ...issue(10), unitId: 'other' },
      { ...issue(10), date: '1404/1/11' }, issue(10, 'tile', 'tile'),
    ])
    expect(validateCheckout(data, log(5), date)).toMatchObject({ blocked: true, itemIds: ['cement'] })
    const wrongSpace = { ...log(1), location: { ...location, spaceId: 'other' } }
    expect(validateCheckout(ledger([issue(10)]), wrongSpace, date).blocked).toBe(true)
  })

  it('sums split issues, repeated materials and prior consumption without counting a resubmission twice', () => {
    const data = { ...ledger([issue(2), issue(3, 'second')]), reports: [report(2), report(99, '1404/1/11')] }
    const current = { ...log(3), materialsConsumed: [material(1), material(2)] }
    expect(validateCheckout(data, current, date).blocked).toBe(false)
    expect(validateCheckout(data, log(4), date)).toMatchObject({ blocked: true, reason: expect.stringContaining('کمتر') })
    expect(validateCheckout(data, log(5, 'old'), date).blocked).toBe(false)
  })

  it('checks every required or newly reported item and allows partial progress', () => {
    const data = ledger([issue(1)])
    expect(validateCheckout(data, log(1), date).blocked).toBe(false)
    const current = { ...log(1), materialsConsumed: [material(1), material(2, 'sand')] }
    expect(validateCheckout(data, current, date)).toMatchObject({ blocked: true, itemIds: ['sand'] })
    const extra = { ...task, requiredMaterials: [material(1), material(5, 'tile')] }
    expect(validateCheckout({ ...data, task: extra }, log(1), date)).toMatchObject({ itemIds: ['tile'] })
  })

  it('does not release earlier consumption when a log ID is reused on another day', () => {
    const data = { ...ledger([issue(5)]), reports: [report(4)] }
    expect(validateCheckout(data, log(2, 'old'), '1404/1/11').blocked).toBe(true)
  })

  it('rejects duplicate issues, negative values and incompatible units', () => {
    expect(() => validateCheckout(ledger([issue(1), issue(1)]), log(2), date)).toThrow(/Duplicate/)
    expect(() => validateCheckout(ledger(), log(-1), date)).toThrow(RangeError)
    const data = ledger([{ ...issue(1), ...material(1, 'cement', 'bag') }])
    expect(() => validateCheckout(data, log(1), date)).toThrow(/unit mismatch/)
  })
})

describe('alerts', () => {
  const prerequisites: MasterWbsResourceRule[] = [
    { kind: 'labor', trade: 'tiling', leadTimeDays: 15, notify: 'projectManager' },
    { kind: 'material', ...material(1, 'tile'), leadTimeDays: 15, notify: 'warehouseKeeper' },
    { kind: 'material', ...material(1), leadTimeDays: 1, notify: 'warehouseKeeper' },
    { kind: 'tool', ...material(1, 'cutter', 'pcs'), leadTimeDays: 3, notify: 'warehouseKeeper' },
    { kind: 'activity', predecessorId: 'base', leadTimeDays: 20 },
  ]
  const planned = { taskId: 't', projectId: 'p', startDate: '1404/1/16' as const, prerequisites }

  it('uses per-resource lead times and recipients up to the start day inclusive', () => {
    expect(prerequisiteAlerts([planned], '1404/1/1')).toMatchObject([
      { kind: 'labor', notify: 'projectManager', daysUntilStart: 15 },
      { kind: 'material', itemId: 'tile', notify: 'warehouseKeeper', daysUntilStart: 15 },
    ])
    expect(prerequisiteAlerts([planned], '1404/1/13').map(a => a.kind)).toEqual(['labor', 'material', 'tool'])
    expect(prerequisiteAlerts([planned], '1404/1/15')).toHaveLength(4)
    expect(prerequisiteAlerts([planned], '1404/1/16')).toHaveLength(4)
    expect(prerequisiteAlerts([planned], '1404/1/17')).toEqual([])
  })

  it('uses the Jalali leap day across Nowruz and rejects an invalid date', () => {
    const tomorrow = { ...planned, startDate: '1404/01/01' as const }
    expect(prerequisiteAlerts([tomorrow], '1403/12/29')[0]!.daysUntilStart).toBe(2)
    expect(prerequisiteAlerts([tomorrow], '1403/12/30')[0]!.daysUntilStart).toBe(1)
    expect(prerequisiteAlerts([planned], '1403/12/30')).toEqual([])
    expect(() => prerequisiteAlerts([planned], '1404/12/30')).toThrow(RangeError)
  })

  it('reports depleted and threshold stock independently of upcoming work', () => {
    const items: InventoryItem[] = [-1, 0, 1, 2, 3].map(onHand => ({
      id: String(onHand), projectId: 'p', name: 'cement', unit: 'kg', kind: 'material',
      onHand, reorderThreshold: 2, leadTimeDays: 15,
    }))
    expect(lowStockAlerts(items).map(alert => alert.kind)).toEqual(['outOfStock', 'outOfStock', 'lowStock', 'lowStock'])
  })
})

describe('material variance', () => {
  const options = { period: 'weekly', from: '1404/1/4', to: date, status: 'completed', allowableWastePercent: 5 } as const
  const data = { ...ledger([issue(60), issue(40, 'b')]), reports: [report(95)] }

  it('distinguishes open work from final waste at the limit', () => {
    expect(auditMaterialVariance(data, { ...options, status: 'in_progress' })[0]).toMatchObject({
      classification: 'in_progress', requiresPmDecision: false,
    })
    expect(auditMaterialVariance(data, options)[0]).toMatchObject({
      variance: 5, variancePercent: 5, classification: 'allowable_waste', requiresPmDecision: false,
    })
  })

  it.each([[94, 6], [101, -1]])('flags %d consumption as a discrepancy', (value, variance) => {
    expect(auditMaterialVariance({ ...data, reports: [report(value)] }, options)[0]).toMatchObject({
      variancePercent: variance, classification: 'discrepancy', requiresPmDecision: true,
    })
  })

  it('groups per item and scopes issues and logs by project, task, location and date range', () => {
    const scoped = {
      ...ledger([issue(0.3), issue(8, 'sand', 'sand'), { ...issue(9), date: '1404/1/3' }]),
      reports: [report(0.1, '1404/1/4'), report(0.2), report(9, '1404/1/11'), { ...report(9), projectId: 'x' },
        { ...report(9), taskLogs: [{ ...log(9), taskId: 'x' }, { ...log(9), location: { ...location, unitId: 'x' } }] }],
    }
    expect(auditMaterialVariance(scoped, options)).toMatchObject([
      { itemId: 'cement', reported: 0.3, variance: 0, classification: 'matched' },
      { itemId: 'sand', issued: 8, reported: 0, variancePercent: 100, classification: 'discrepancy' },
    ])
  })

  it('keeps the percentage undefined when there is no issue and validates limits', () => {
    expect(auditMaterialVariance({ ...ledger(), reports: [report(3)] }, options)[0]).toMatchObject({
      classification: 'discrepancy', variancePercent: null, variance: -3,
    })
    expect(() => auditMaterialVariance(data, { ...options, allowableWastePercent: -1 })).toThrow(RangeError)
    expect(() => auditMaterialVariance(data, { ...options, from: '1404/1/11' })).toThrow(RangeError)
  })
})
