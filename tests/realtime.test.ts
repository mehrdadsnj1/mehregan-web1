import { QueryClient } from '@tanstack/vue-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApiError, apiClient } from '../src/services/apiClient'
import {
  connectApiActivity,
  disconnectRealtime,
  noteLocalInvalidation,
  setupRealtime,
} from '../src/services/realtime'

const config = vi.hoisted(() => ({ wsUrl: '', apiBaseUrl: 'https://api.test' }))
vi.mock('../src/services/config', () => config)

const sockets: Socket[] = []
class Socket {
  send = vi.fn()
  close = vi.fn()
  onopen?: () => void
  onerror?: () => void
  onclose?: () => void
  onmessage?: (message: { data: string }) => void
  constructor(readonly url: string) {
    sockets.push(this)
  }
  message(body: unknown) {
    this.onmessage?.({ data: JSON.stringify(body) })
  }
}
const first = ['mehregan', 'warehouse', { projectId: 'p' }]
const second = ['mehregan', 'warehouse', { projectId: 'other' }]
const users = ['mehregan', 'users']
const receive = vi.fn()
const cache = new QueryClient()
let cleanup: () => void

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', Socket)
  config.wsUrl = 'wss://events.test/ws'
  apiClient.setAccessToken('access')
  cleanup = setupRealtime(cache)
  for (const key of [first, second, users]) cache.setQueryData(key, [])
})

afterEach(() => {
  cleanup()
  cache.clear()
  apiClient.setAccessToken(null)
  sockets.length = 0
  receive.mockClear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('authenticates in the first frame and scopes activity and invalidation to the subscribed project', () => {
  const stop = connectApiActivity('p', 'self', 'پروژه', receive)
  const ws = sockets[0]!
  ws.onopen!()
  expect(ws.url).toBe('wss://events.test/ws')
  expect(JSON.parse(ws.send.mock.calls[0]![0])).toEqual({
    type: 'subscribe',
    accessToken: 'access',
    projectId: 'p',
    activity: 'پروژه',
  })
  const frame = { type: 'activity', projectId: 'p', userId: 'a', activity: 'انبار' }
  ws.message(frame)
  ws.message({ type: 'ready', projectId: 'p', activities: [] })
  ws.message({ ...frame, projectId: 'other' })
  ws.message({ ...frame, activity: {} })
  ws.onmessage!({ data: '{' })
  expect(receive).not.toHaveBeenCalled()
  ws.message(frame)
  expect(receive).toHaveBeenCalledWith('a', 'انبار')

  for (const key of [first, users]) cache.setQueryData(key, [])
  ws.message({ type: 'invalidate', projectId: 'p', keys: ['warehouse'] })
  expect(cache.getQueryState(first)?.isInvalidated).toBe(true)
  expect(cache.getQueryState(second)?.isInvalidated).toBe(false)
  expect(cache.getQueryState(users)?.isInvalidated).toBe(false)
  stop()
  ws.message(frame)
  expect(receive).toHaveBeenCalledTimes(1)
  expect(ws.close).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('polls through repeated socket failures, backs off exponentially and stops polling after ready', async () => {
  const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
    revision: '1',
    activities: [{ userId: 'a', activity: 'کارگاه' }],
  })
  connectApiActivity('p', 'self', 'پروژه', receive)
  sockets[0]!.onerror!()
  sockets[0]!.onclose!()
  await vi.advanceTimersByTimeAsync(999)
  expect(sockets).toHaveLength(1)
  expect(receive).toHaveBeenCalledWith('a', 'کارگاه')
  await vi.advanceTimersByTimeAsync(1)
  sockets[1]!.onclose!()
  await vi.advanceTimersByTimeAsync(1999)
  expect(sockets).toHaveLength(2)
  await vi.advanceTimersByTimeAsync(1)
  sockets[2]!.message({ type: 'ready', projectId: 'p', activities: [] })
  expect(receive).toHaveBeenLastCalledWith('a', '')
  await vi.advanceTimersByTimeAsync(11_000)
  expect(post).toHaveBeenCalledTimes(1)
  sockets[2]!.onclose!()
  await vi.advanceTimersByTimeAsync(1000)
  expect(sockets).toHaveLength(4)
})

it('polls when WebSocket is unavailable and recovers after an offline interval', async () => {
  vi.stubGlobal('WebSocket', undefined)
  const post = vi
    .spyOn(apiClient, 'post')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ revision: '1', activities: [] })
  connectApiActivity('p/2', '', 'پروژه', receive)
  expect(sockets).toHaveLength(0)
  expect(post).toHaveBeenCalledWith(
    '/projects/p%2F2/events/poll',
    { activity: '' },
    {
      signal: expect.any(AbortSignal),
    },
  )
  await vi.advanceTimersByTimeAsync(10_000)
  expect(cache.getQueryState(users)?.isInvalidated).toBe(true)
  cache.setQueryData(users, [])
  await vi.advanceTimersByTimeAsync(10_000)
  expect(cache.getQueryState(users)?.isInvalidated).toBe(false)
  post.mockResolvedValueOnce({ revision: '2', activities: [] })
  await vi.advanceTimersByTimeAsync(10_000)
  expect(cache.getQueryState(users)?.isInvalidated).toBe(true)
})

it('times out a silent socket and cancels polling and retries on session changes', async () => {
  let finish!: (value: unknown) => void
  const pending = new Promise((resolve) => {
    finish = resolve
  })
  const post = vi.spyOn(apiClient, 'post').mockReturnValue(pending)
  connectApiActivity('p', 'self', 'پروژه', receive)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(post).toHaveBeenCalledOnce()
  disconnectRealtime()
  expect(post.mock.calls[0]![2]?.signal?.aborted).toBe(true)
  finish({ revision: '1', activities: [{ userId: 'a', activity: 'قدیم' }] })
  await vi.advanceTimersByTimeAsync(30_000)
  expect(receive).not.toHaveBeenCalled()
  expect(sockets).toHaveLength(1)
  expect(post).toHaveBeenCalledOnce()
})

it('reconciles permissions and stops polling if the project is no longer accessible', async () => {
  vi.stubGlobal('WebSocket', undefined)
  const post = vi
    .spyOn(apiClient, 'post')
    .mockRejectedValue(new ApiError(403, { code: 'FORBIDDEN', message: 'دسترسی ندارید.' }))
  connectApiActivity('p', 'self', 'پروژه', receive)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(post).toHaveBeenCalledOnce()
  expect(cache.getQueryState(users)?.isInvalidated).toBe(true)
  expect(cache.getQueryState(first)?.isInvalidated).toBe(false)
})

it.each([
  ['/api/v1', 'http://192.168.1.10:5173', 'ws://192.168.1.10:5173/api/v1/events'],
  ['/api/v1/', 'https://app.test', 'wss://app.test/api/v1/events'],
  ['http://192.168.1.10:3000/api/v1', 'http://app.test', 'ws://192.168.1.10:3000/api/v1/events'],
  ['https://example.com/api/v1', 'https://app.test', 'wss://example.com/api/v1/events'],
])('connects through %s from %s without an override', (base, origin, expected) => {
  vi.stubGlobal('location', { origin })
  config.wsUrl = ''
  config.apiBaseUrl = base
  connectApiActivity('p', 'self', 'پروژه', receive)
  expect(sockets[0]?.url).toBe(expected)
})

it('does not abort in-flight queries on ready/local echoes and reuses the open socket for activity updates', () => {
  const invalidateSpy = vi.spyOn(cache, 'invalidateQueries')
  const stop = connectApiActivity('p', 'self', 'پروژه', receive)
  const ws = sockets[0]!
  ws.onopen!()
  ws.message({ type: 'ready', projectId: 'p', activities: [] })
  expect(invalidateSpy).toHaveBeenLastCalledWith(expect.any(Object), { cancelRefetch: false })

  invalidateSpy.mockClear()
  stop.update?.('self', 'گانت')
  expect(sockets).toHaveLength(1)
  expect(JSON.parse(ws.send.mock.calls[1]![0])).toEqual({
    type: 'subscribe',
    accessToken: 'access',
    projectId: 'p',
    activity: 'گانت',
  })
  ws.message({ type: 'ready', projectId: 'p', activities: [] })
  expect(invalidateSpy).not.toHaveBeenCalled()

  noteLocalInvalidation()
  ws.message({ type: 'invalidate', projectId: 'p', keys: ['users', 'presence'] })
  expect(invalidateSpy).toHaveBeenLastCalledWith(expect.any(Object), { cancelRefetch: false })

  vi.advanceTimersByTime(1500)
  ws.message({ type: 'invalidate', projectId: 'p', keys: ['users', 'presence'] })
  expect(invalidateSpy).toHaveBeenLastCalledWith(expect.any(Object), { cancelRefetch: true })
  stop()
})
