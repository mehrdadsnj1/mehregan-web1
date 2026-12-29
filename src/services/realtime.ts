import type { QueryClient } from '@tanstack/vue-query'
import { routes } from './adapters/api/routes'
import { ApiError, apiClient } from './apiClient'
import { apiBaseUrl, wsUrl as override } from './config'

export function eventsUrl(base: string, origin = globalThis.location?.origin) {
  if (!base || (base.startsWith('/') && !origin)) return ''
  const url = new URL(base.replace(/\/+$/, '') + '/events', origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

type Activity = { userId: string; activity: string }
type Snapshot = { activities: Activity[]; revision: string }
const caches = new Set<QueryClient>()
const connections = new Set<() => void>()
let lastLocalInvalidation = 0

export function noteLocalInvalidation() {
  lastLocalInvalidation = Date.now()
}

export function disconnectRealtime() {
  for (const stop of connections) stop()
}

export function setupRealtime(cache: QueryClient) {
  caches.add(cache)
  return () => {
    caches.delete(cache)
    if (!caches.size) disconnectRealtime()
  }
}

function invalidate(projectId: string, keys?: string[], cancelRefetch = true) {
  for (const cache of caches) {
    void cache.invalidateQueries(
      {
        queryKey: ['mehregan'],
        predicate: ({ queryKey: [, domain, scope] }) => {
          if (keys && !keys.includes(String(domain))) return false
          if (scope && typeof scope === 'object' && 'projectId' in scope) return scope.projectId === projectId
          return true
        },
      },
      { cancelRefetch },
    )
  }
}

function isActivity(row: unknown): row is Activity {
  return (
    !!row &&
    typeof row === 'object' &&
    'userId' in row &&
    typeof row.userId === 'string' &&
    row.userId.length > 0 &&
    'activity' in row &&
    typeof row.activity === 'string'
  )
}

function isList(rows: unknown): rows is Activity[] {
  return Array.isArray(rows) && rows.every(isActivity)
}

export type ActivityConnection = (() => void) & {
  update?: (userId: string, title: string) => void
}

export function connectApiActivity(
  projectId: string,
  userId: string,
  title: string,
  receive: (id: string, name: string) => void,
): ActivityConnection {
  const wsUrl = override || eventsUrl(apiBaseUrl)
  let activity = userId ? title : ''
  const peers = new Set<string>()
  let socket: WebSocket | undefined
  let opened = false
  let polling: AbortController | undefined
  let revision: string | undefined
  let retry = 1000
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let readyTimer: ReturnType<typeof setTimeout> | undefined
  let pollTimer: ReturnType<typeof setTimeout> | undefined

  function update(row: Activity) {
    if (row.activity) peers.add(row.userId)
    else peers.delete(row.userId)
    receive(row.userId, row.activity)
  }
  function replace(rows: Activity[]) {
    const current = new Set(rows.map((row) => row.userId))
    for (const id of peers) if (!current.has(id)) update({ userId: id, activity: '' })
    rows.forEach(update)
  }
  function stopPolling() {
    clearTimeout(pollTimer)
    polling?.abort()
    polling = undefined
    revision = undefined
  }
  function closeSocket(previous: WebSocket | undefined) {
    if (!previous) return
    if (previous.readyState === 0) {
      // Closing while CONNECTING makes Chromium emit a console error; wait for open then close cleanly.
      previous.onopen = () => previous.close()
      return
    }
    previous.close()
  }
  function stop() {
    connections.delete(stop)
    clearTimeout(reconnectTimer)
    clearTimeout(readyTimer)
    stopPolling()
    const previous = socket
    socket = undefined
    opened = false
    closeSocket(previous)
  }

  function sendSubscribe(ws: WebSocket) {
    const accessToken = apiClient.getAccessToken()
    if (!accessToken) return stop()
    ws.send(JSON.stringify({ type: 'subscribe', projectId, accessToken, activity }))
  }

  async function poll(signal: AbortSignal) {
    if (!apiClient.getAccessToken()) return stop()
    try {
      const snapshot = await apiClient.post<Snapshot>(
        routes.pollEvents[1].replace('{projectId}', encodeURIComponent(projectId)),
        { activity },
        { signal },
      )
      if (signal.aborted) return
      if (isList(snapshot.activities)) replace(snapshot.activities)
      if (revision !== snapshot.revision) invalidate(projectId, undefined, false)
      revision = snapshot.revision
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
        invalidate(projectId, ['projects', 'members', 'roles', 'users', 'disabledModules', 'presence'])
        return stop()
      }
      // A missed poll is retried on the next interval. Session expiry stops the transport.
    }
    if (!signal.aborted) pollTimer = setTimeout(() => void poll(signal), 10_000)
  }
  function fallback() {
    clearTimeout(readyTimer)
    const previous = socket
    socket = undefined
    opened = false
    closeSocket(previous)
    if (!polling) {
      polling = new AbortController()
      void poll(polling.signal)
    }
    if (wsUrl && typeof WebSocket !== 'undefined' && connections.has(stop)) {
      reconnectTimer = setTimeout(connect, retry)
      retry = Math.min(30_000, retry * 2)
    }
  }

  function connect() {
    if (!apiClient.getAccessToken()) return stop()
    if (!wsUrl || typeof WebSocket === 'undefined') return fallback()
    let ws: WebSocket
    try {
      ws = new WebSocket(wsUrl)
    } catch {
      return fallback()
    }
    socket = ws
    opened = false
    let ready = false
    readyTimer = setTimeout(fallback, 10_000)
    ws.onerror = ws.onclose = () => {
      if (socket === ws) fallback()
    }
    ws.onopen = () => {
      if (socket !== ws) return
      opened = true
      sendSubscribe(ws)
    }
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return
      let event: unknown
      try {
        event = JSON.parse(data)
      } catch {
        return
      }
      if (!event || typeof event !== 'object' || !('type' in event)) return
      if (!('projectId' in event) || event.projectId !== projectId) return
      if (event.type === 'ready' && 'activities' in event && isList(event.activities)) {
        const wasReady = ready
        clearTimeout(readyTimer)
        ready = true
        retry = 1000
        stopPolling()
        replace(event.activities)
        // Reconcile changes missed while disconnected, including membership or grant revocation.
        if (!wasReady) invalidate(projectId, undefined, false)
      } else if (ready && event.type === 'activity' && isActivity(event)) {
        update(event)
      } else if (ready && event.type === 'invalidate' && 'keys' in event) {
        if (Array.isArray(event.keys) && event.keys.every((k) => typeof k === 'string' && k.length)) {
          const cancelRefetch = Date.now() - lastLocalInvalidation > 1000
          invalidate(projectId, event.keys, cancelRefetch)
        }
      }
    }
  }
  const connection: ActivityConnection = Object.assign(stop, {
    update(nextUserId: string, nextTitle: string) {
      const next = nextUserId ? nextTitle : ''
      if (next === activity) return
      activity = next
      if (socket && opened) sendSubscribe(socket)
    },
  })
  connections.add(stop)
  connect()
  return connection
}
