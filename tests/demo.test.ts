import { it, expect, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { seedData } from '../src/services/seedData'
import { checkConsumption, warehouseAlerts, reviewVariance } from '../src/services/warehouse'
import { createMehreganApp } from '../src/app'
import { useAuth } from '../src/stores/auth'
import { home } from '../src/router/pages'
import type { RoleKey } from '../src/types/rbac'

const data = seedData()
it('connects the four report and purchase stages to the ledger and approved billing', () => {
  expect(data.tasks).toHaveLength(60)
  expect(data.schedule).toHaveLength(data.tasks.length)
  expect(data.dependencies.some((d) => d.source === 'crewContinuity')).toBe(true)
  expect(data.projects[0]!.startDate < data.today).toBe(true)
  expect(new Set(data.reports.map((r) => r.review.status)).size).toBe(4)
  expect(new Set(data.purchases.map((p) => p.status)).size).toBe(4)
  for (const item of data.items) {
    const balance = data.transactions
      .filter((t) => t.itemId === item.id)
      .reduce((n, t) => n + (t.type === 'IN' ? 1 : -1) * t.quantity.value, 0)
    expect(balance).toBe(item.onHand)
  }
  expect(data.statements).toHaveLength(1)
  expect(data.statements[0]?.virtual.reportId).toBe(data.reports[0]?.id)
  expect(data.statements[0]?.actual?.amountRial).toBe(58800000)
})
it('enforces checkout, lead time, low stock and completed variance', async () => {
  const log = data.reports[3]!.taskLogs[0]!
  expect((await checkConsumption(log, data.today)).blocked).toBe(false)
  const ceiling = data.tasks.find((t) => t.location.unitId === '3A' && t.wbsItemId === 'ceiling')!
  expect(
    await checkConsumption(
      {
        ...log,
        taskId: ceiling.id,
        location: ceiling.location,
        materialsConsumed: ceiling.requiredMaterials,
      },
      data.today,
    ),
  ).toMatchObject({ blocked: true, reason: 'منابع مصرفی از انبار خروج نشده است' })
  const alerts = await warehouseAlerts()
  expect(alerts.stock).toContainEqual(expect.objectContaining({ kind: 'outOfStock', itemId: 'glue' }))
  const tile = data.tasks.find((t) => t.location.unitId === '3A' && t.wbsItemId === 'tile')!
  expect(alerts.shortages).toContainEqual(
    expect.objectContaining({ taskId: tile.id, itemId: 'ceramic', daysUntilStart: 15 }),
  )
  const approved = data.reports[0]!
  expect(
    (
      await reviewVariance(approved.taskLogs[0]!.taskId, {
        from: approved.date,
        to: data.today,
        period: 'weekly',
        status: 'completed',
        allowableWastePercent: 5,
      })
    )[0],
  ).toMatchObject({ requiresPmDecision: true, variance: 50 })
})
it('guards deep links and resolves all eight landing pages', async () => {
  const { router, pinia } = createMehreganApp(createMemoryHistory())
  await router.push('/')
  const auth = useAuth(pinia)
  for (const role of Object.keys(home) as RoleKey[]) {
    auth.role = role
    await router.replace('/')
    expect(router.currentRoute.value.name).toBe(home[role])
    expect(auth.can('rbac.update')).toBe(role === 'systemAdmin')
  }
  await router.push('/settings')
  expect(router.currentRoute.value.name).toBe('statements')
})
it('persists detached snapshots and restores defaults on reset', async () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k),
    setItem: (k: string, v: string) => storage.set(k, v),
  })
  try {
    const db = await import('../src/services/mockDb')
    const users = await db.read('users')
    users[0]!.fullName = 'آزمون'
    expect(await db.read('users')).not.toEqual(users)
    await db.save('users', users)
    vi.resetModules()
    const reopened = await import('../src/services/mockDb')
    expect(await reopened.read('users')).toEqual(users)
    await reopened.resetDemoData()
    await db.resetDemoData()
    expect(await reopened.read('users')).toEqual(data.users)
  } finally {
    vi.unstubAllGlobals()
  }
})
