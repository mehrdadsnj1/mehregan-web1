import { uuid } from '../../../utils/crypto'
import type { QueryClient } from '@tanstack/vue-query'
import type { DemoData } from '../../seedData'
import { apiClient } from '../../apiClient'
import { noteLocalInvalidation } from '../../realtime'
import { routes } from './routes'
import { fromWire, toWire } from './wire'

type Operation = keyof typeof routes
type ReadOperation = { [K in Operation]: (typeof routes)[K][0] extends 'get' ? K : never }[Operation]
type Command = Exclude<Operation, ReadOperation>
type Params = Record<string, string>
const caches = new Set<QueryClient>()

export function connectApiCache(cache: QueryClient) {
  caches.add(cache)
  return () => {
    caches.delete(cache)
  }
}

export function pathFor(operation: Operation, params: Params = {}) {
  return routes[operation][1].replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = params[key]
    if (!value || value === '.' || value === '..') throw new Error('شناسه درخواست معتبر نیست.')
    return encodeURIComponent(value)
  })
}

export async function get<T>(operation: ReadOperation, params?: Params): Promise<T> {
  return fromWire<T>(await apiClient.get(pathFor(operation, params)))
}

export async function readDomain<K extends keyof DemoData>(
  key: K,
  signal: AbortSignal,
): Promise<DemoData[K]> {
  const value = await apiClient.get(pathFor(key), { signal })
  return fromWire<Pick<DemoData, K>>({ [key]: value })[key]
}

const previews = new Set<Command>([
  'checkConsumption',
  'reviewVariance',
  'previewOptimization',
  'importSnapshot',
])
const versioned = new Set<Command>([
  'reviewReport',
  'resolveVariance',
  'recordAsBuilt',
  'finalizeStatements',
  'upsertStatementDeduction',
  'receivePurchase',
  'referPurchase',
  'saveOrder',
  'saveGantt',
  'publishSchedule',
  'previewOptimization',
  'createProject',
  'publishProject',
  'importWbs',
])

export async function invalidateApi(scope = ['mehregan']) {
  noteLocalInvalidation()
  await Promise.all([...caches].map((cache) => cache.invalidateQueries({ queryKey: scope })))
}

export async function send<T = void>(
  operation: Command,
  params: Params,
  body?: unknown,
  revision?: string | number,
  idempotencyKey?: string,
): Promise<T> {
  if (versioned.has(operation) && (revision == null || revision === ''))
    throw new Error('نسخه اطلاعات در دسترس نیست. صفحه را دوباره بارگیری کنید.')
  const write = !previews.has(operation)
  const method = routes[operation][0]
  const value = await apiClient[method](pathFor(operation, params), toWire(body), {
    ...(revision !== undefined && { revision }),
    ...(write && { idempotencyKey: idempotencyKey ?? uuid() }),
  })
  if (write && operation !== 'changePassword') {
    // Successful HTTP commands must update this tab even if event delivery is delayed.
    const scope = operation === 'updatePresence' ? ['mehregan', 'presence'] : ['mehregan']
    await invalidateApi(scope)
  }
  return fromWire<T>(value)
}
