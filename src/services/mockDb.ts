import { cloneData, openChannel } from '../utils/browser'
import { isApi } from './config'
import { migrateReportLinks } from './reportMigration'
import { projectInventory } from './planning'
import { migrateWarehouse } from '../engines/procurementRules'
import { seedData, type DemoData } from './seedData'
import { migrateWbs } from '../engines/wbsRules'
import { home } from '../types/rbac'
import { setupVersion } from '../types/project'
import type { Snapshot } from '../types/backup'
import { builtIn, normalizeRole, permissionCatalog } from './permissions'
import {
  migrateDailyGrants,
  migrateGanttGrants,
  migrateReviewGrants,
  migrateStatementGrants,
  migrateUsers,
  projectGrants,
} from './seedAccess'
import { migrateProjects } from '../engines/projectWizard'

const key = 'mehregan.demo.v1'
export type Database = DemoData & {
  snapshots: Snapshot[]
  setupVersion: number
  catalog?: Record<string, import('../types/catalog').CatalogWorkspace>
  setupReplays?: { scope: string; fingerprint: string; projectId: string }[]
}
function fresh(): Database {
  const data = seedData()
  migrateProjects(data)
  migrateWarehouse(data)
  migrateUsers(data.users)
  return { ...data, snapshots: [], setupVersion }
}
function load(): Database {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    if (raw) {
      const data: Database = JSON.parse(raw)
      if (data.projects?.length && data.users?.length && data.roles?.length) {
        if (!data.setupVersion) {
          for (const role of data.roles) role.permissionIds.push(...projectGrants(role.id))
        }
        if (!data.setupVersion || data.setupVersion < 2) {
          migrateGanttGrants(data.roles)
          data.setupVersion = 2
        }
        data.items ??= []
        data.reports ??= []
        data.workOrders ??= []
        data.tasks ??= []
        data.transactions ??= []
        data.purchases ??= []
        if (data.setupVersion < 3) {
          for (const project of data.projects) {
            if (!data.items.some((item) => item.projectId === project.id))
              data.items.push(...projectInventory(project.id))
          }
          data.setupVersion = 3
        }
        if (data.setupVersion < 4) {
          migrateDailyGrants(data.roles)
          migrateReportLinks(data)
          data.setupVersion = 4
        }
        if (data.setupVersion < 5) {
          migrateReviewGrants(data.roles)
          data.setupVersion = 5
        }
        if (data.setupVersion < 6) {
          migrateUsers(data.users)
          data.setupVersion = 6
        }
        if (data.setupVersion < 7) {
          migrateStatementGrants(data.roles)
          data.setupVersion = 7
        }
        migrateUsers(data.users)
        data.varianceDecisions ??= []
        data.statements ??= []
        data.statementDeductions ??= []
        data.rates ??= []
        data.roles = data.roles.map((r) =>
          normalizeRole({ ...r, landing: r.landing ?? (builtIn(r.id) ? home[r.id] : 'profile') }),
        )
        if (data.wbs) migrateWbs(data.wbs)
        migrateProjects(data)
        if (data.setupVersion < setupVersion) data.setupVersion = setupVersion
        migrateWarehouse(data)
        data.permissions = permissionCatalog()
        data.disabledModules ??= []
        data.snapshots = (data.snapshots ?? []).slice(0, 5)
        return data
      }
    }
  } catch {
    /* No usable demo yet. */
  }
  return fresh()
}
let state: Database
if (!isApi) state = load()

export function requireMock() {
  if (isApi) throw new Error('پایگاه داده دمو در حالت API غیرفعال است.')
}
type Listener = (data: DemoData, keys: (keyof DemoData)[]) => void
const subscribers = new Set<Listener>()
export function subscribe(listener: Listener) {
  subscribers.add(listener)
  return () => {
    subscribers.delete(listener)
  }
}
function publish(next: Database) {
  const keys = (Object.keys(next) as (keyof Database)[]).filter(
    (k): k is keyof DemoData =>
      k !== 'snapshots' && k !== 'setupVersion' && k !== 'setupReplays' && k !== 'catalog' && JSON.stringify(state[k]) !== JSON.stringify(next[k]),
  )
  state = next
  for (const listener of subscribers) listener(next, keys)
}
let channel: BroadcastChannel | undefined
export function syncTabs() {
  requireMock()
  function refresh() {
    publish(load())
  }
  function onStorage(e: StorageEvent) {
    if (e.key === key) refresh()
  }
  channel = openChannel(key)
  if (channel) channel.onmessage = refresh
  // A broadcast can arrive before the receiving tab sees the new localStorage value.
  window.addEventListener('storage', onStorage)
  return () => {
    channel?.close()
    channel = undefined
    window.removeEventListener('storage', onStorage)
  }
}
function commit(next: Database, retainingNewSnapshot = false) {
  next.snapshots = next.snapshots.slice(0, 5)
  // Keep room for other origin data and evict oldest history before touching live data.
  for (;;) {
    const json = JSON.stringify(next)
    try {
      if (json.length > 2_000_000) throw new DOMException('Storage budget', 'QuotaExceededError')
      globalThis.localStorage?.setItem(key, json)
      break
    } catch (error) {
      if (
        (error as Error).name === 'QuotaExceededError' &&
        next.snapshots.length > (retainingNewSnapshot ? 1 : 0)
      ) {
        next.snapshots.pop()
        continue
      }
      throw new Error('ذخیره انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.')
    }
  }
  publish(next)
  channel?.postMessage('updated')
}
export function inspect() {
  requireMock()
  return cloneData(state)
}
export function transaction<T>(change: (draft: Database) => T) {
  const draft = inspect()
  const result = change(draft)
  commit(draft, draft.snapshots.length > state.snapshots.length)
  return cloneData(result)
}
// A competing tab can commit before its BroadcastChannel notification arrives.
export async function reviewTransaction<T>(change: (draft: Database) => T) {
  requireMock()
  function run() {
    if (globalThis.localStorage?.getItem?.(key)) publish(load())
    return transaction(change)
  }
  const locks = globalThis.navigator?.locks
  return locks ? locks.request(key + '.reviews', async () => run()) : run()
}
export async function resetDemoData() {
  requireMock()
  commit(fresh())
}
export async function read<K extends keyof DemoData>(domain: K): Promise<DemoData[K]> {
  requireMock()
  return cloneData(state[domain])
}
export async function save<
  K extends Exclude<
    keyof DemoData,
    | 'roles'
    | 'permissions'
    | 'members'
    | 'disabledModules'
    | 'wbs'
    | 'links'
    | 'projects'
    | 'tasks'
    | 'schedule'
    | 'dependencies'
    | 'items'
    | 'purchases'
    | 'transactions'
    | 'reports'
    | 'workOrders'
    | 'statements'
    | 'statementDeductions'
    | 'varianceDecisions'
  >,
>(domain: K, value: DemoData[K]) {
  if (['statements', 'statementDeductions', 'varianceDecisions'].includes(domain))
    throw new Error('ثبت این سوابق فقط از مسیر تأیید مجاز است.')
  if (['reports', 'workOrders'].includes(domain)) throw new Error('ثبت گزارش فقط از کارتابل روزانه مجاز است.')
  if (['items', 'purchases', 'transactions'].includes(domain))
    throw new Error('عملیات انبار و خرید باید از مسیر ثبت سند انجام شود.')
  return transaction((draft) => {
    draft[domain] = JSON.parse(JSON.stringify(value))
    return draft[domain]
  })
}
