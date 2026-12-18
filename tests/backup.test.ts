import { beforeEach, expect, it, vi } from 'vitest'
import {
  createSnapshot,
  listSnapshots,
  exportSnapshot,
  importSnapshot,
  restoreSnapshot,
} from '../src/services/backup'
import { allSlices, slices } from '../src/types/backup'
import { inspect, resetDemoData, transaction } from '../src/services/mockDb'
import { projectId } from '../src/services/planning'
const admin = { userId: 'systemAdmin', role: 'systemAdmin', projectId } as const
beforeEach(resetDemoData)
it.each(allSlices)('restores only %s from a full JSON round trip', async (id) => {
  const snapshot = await createSnapshot(admin, allSlices)
  const uploaded = await importSnapshot(admin, await exportSnapshot(admin, snapshot))
  transaction((db) => {
    db.wbs[0]!.name = 'نسخه فعلی'
    db.links[0]!.lagDays = 9
    db.projects[0]!.name = 'پروژه'
    db.schedule[0]!.durationDays = 7
    db.tasks[0]!.name = 'فعالیت جدید'
    db.dependencies = []
    db.reports[0]!.media = [{ id: 'm', imageUrl: 'photo', caption: 'تصویر', location: db.tasks[0]!.location }]
    db.workOrders = []
    db.items[0]!.onHand = 147
    db.transactions = []
    db.purchases = []
    db.contractors[0]!.name = 'پیمانکار جدید'
    db.statements = []
    db.rates = []
    db.users[0]!.fullName = 'مدیر جدید'
    db.roles[1]!.landing = 'profile'
    db.disabledModules = ['warehouse']
    db.presence = []
  })
  const expected = inspect()
  for (const key of slices[id].keys) Object.assign(expected, { [key]: snapshot.data[key] })
  await restoreSnapshot(admin, uploaded, [id])
  expect(inspect()).toStrictEqual(expected)
})
it('round trips a subset, rejects absent or empty selections, invalid data and removal of admin access', async () => {
  const item = await createSnapshot(admin, ['users', 'wbs'])
  expect(Object.keys(item.data).sort()).toEqual([...slices.users.keys, ...slices.wbs.keys].sort())
  const before = inspect()
  await expect(createSnapshot(admin, [])).rejects.toThrow()
  await expect(restoreSnapshot(admin, item, ['projects', 'wbs'])).rejects.toThrow()
  await expect(restoreSnapshot(admin, item, [])).rejects.toThrow()
  await expect(importSnapshot(admin, '{')).rejects.toThrow()
  for (const invalid of [
    { ...item, version: 2 },
    { ...item, data: { ...item.data, users: 42 } },
    { ...item, data: { ...item.data, wbs: [{}] } },
    { ...item, data: { ...item.data, snapshots: [] } },
  ])
    await expect(importSnapshot(admin, JSON.stringify(invalid))).rejects.toThrow()
  item.data.members = item.data.members!.filter((m) => m.userId !== admin.userId)
  await expect(restoreSnapshot(admin, item, ['users', 'wbs'])).rejects.toThrow()
  expect(inspect()).toStrictEqual(before)
})
it('limits history to the five latest snapshots and never nests earlier backups', async () => {
  const ids = []
  for (let i = 0; i < 7; i++) ids.push((await createSnapshot(admin, allSlices)).id)
  const history = await listSnapshots(admin)
  expect(history.map((s) => s.id)).toEqual(ids.slice(-5).reverse())
  expect(history[0]?.data).not.toHaveProperty('snapshots')
  await expect(listSnapshots({ ...admin, role: 'projectManager' })).rejects.toThrow()
})
it('evicts the oldest snapshot under quota pressure and rolls back an impossible write', async () => {
  const one = await createSnapshot(admin, ['reports'])
  const quota = new DOMException('No space', 'QuotaExceededError')
  const setItem = vi.fn().mockImplementationOnce(() => {
    throw quota
  })
  vi.stubGlobal('localStorage', { setItem })
  try {
    const newest = await createSnapshot(admin, ['users'])
    expect(setItem).toHaveBeenCalledTimes(2)
    expect(await listSnapshots(admin)).toEqual([newest])
    const before = inspect()
    setItem.mockImplementation(() => {
      throw quota
    })
    await expect(restoreSnapshot(admin, one, ['reports'])).rejects.toThrow()
    expect(inspect()).toStrictEqual(before)
  } finally {
    vi.unstubAllGlobals()
  }
})
it('preserves the original snapshot after an in-place edit to live rows', async () => {
  const original = await createSnapshot(admin, ['users', 'projects'])
  transaction((db) => {
    db.users[0]!.fullName = 'ویرایش'
    db.tasks[0]!.location.floorId = 'new'
  })
  const [stored] = await listSnapshots(admin)
  expect(stored).toStrictEqual(original)
  await restoreSnapshot(admin, stored!, ['users'])
  expect(inspect().users).toStrictEqual(original.data.users)
  expect(inspect().tasks[0]!.location.floorId).toBe('new')
})
