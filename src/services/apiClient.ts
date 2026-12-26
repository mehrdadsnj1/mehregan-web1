import type { AccessTokenResponse, ApiErrorEnvelope, ApiRequestOptions } from '../types/api'
import { apiBaseUrl } from './config'

export class ApiError extends Error implements ApiErrorEnvelope {
  readonly code: string
  readonly fieldErrors?: Record<string, string | string[]>
  readonly details?: unknown

  constructor(
    readonly status: number,
    error: ApiErrorEnvelope,
  ) {
    super(error.message)
    this.name = 'ApiError'
    this.code = error.code
    if (error.fieldErrors) this.fieldErrors = error.fieldErrors
    this.details = error.details
  }
}

async function parseResponse<T>(response: Response, binary: boolean): Promise<T> {
  if (!response.ok) {
    const error: Partial<ApiErrorEnvelope> | null = await response.json().catch(() => null)
    throw new ApiError(response.status, {
      code: error?.code || 'HTTP_' + response.status,
      message: error?.message || 'درخواست انجام نشد. دوباره تلاش کنید.',
      ...(error?.fieldErrors && { fieldErrors: error.fieldErrors }),
      details: error?.details,
    })
  }
  if (binary) return (await response.blob()) as T
  const text = await response.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiError(response.status, { code: 'INVALID_RESPONSE', message: 'پاسخ سرور معتبر نیست.' })
  }
}

function prepareBody(body: unknown, headers: Headers) {
  if (body === undefined) return null
  if (body instanceof FormData) {
    headers.delete('Content-Type')
    const form = new FormData()
    for (const [key, value] of body) form.append(key, value)
    return form
  }
  headers.set('Content-Type', 'application/json')
  return JSON.stringify(body)
}

function prepareHeaders(options: ApiRequestOptions) {
  const headers = new Headers(options.headers)
  if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey)
  if (options.revision !== undefined) {
    const tag = String(options.revision)
    headers.set('If-Match', /^"[^"]*"$/.test(tag) ? tag : '"' + tag + '"')
  }
  return headers
}

function abortReason(signal: AbortSignal) {
  return signal.reason ?? new DOMException('Aborted', 'AbortError')
}

function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw abortReason(signal)
}

// Only the caller's wait is cancelled during a shared refresh.
async function withDeadline<T>(
  caller: AbortSignal | undefined,
  timeoutMs: number,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const deadline = new AbortController()
  const signal = deadline.signal
  const forwardAbort = () => deadline.abort(abortReason(caller!))
  if (caller) {
    checkAbort(caller)
    caller.addEventListener('abort', forwardAbort, { once: true })
  }
  const timer = setTimeout(() => {
    deadline.abort(new ApiError(0, { code: 'TIMEOUT', message: 'زمان انتظار برای پاسخ سرور به پایان رسید.' }))
  }, timeoutMs)
  let onAbort: () => void
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => reject(abortReason(signal))
    signal.addEventListener('abort', onAbort, { once: true })
  })
  try {
    return await Promise.race([work(signal), cancelled])
  } catch (error) {
    checkAbort(signal)
    if (error instanceof TypeError)
      throw new ApiError(0, { code: 'OFFLINE', message: 'اتصال به سرور برقرار نشد. اینترنت را بررسی کنید.' })
    throw error
  } finally {
    caller?.removeEventListener('abort', forwardAbort)
    clearTimeout(timer)
    signal.removeEventListener('abort', onAbort!)
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export function createApiClient(baseUrl: string, defaultTimeout = 20_000) {
  let accessToken: string | null = null
  let session = 0
  let tokenVersion = 0
  let refreshing: Promise<void> | undefined
  const listeners = new Set<() => void>()

  function setAccessToken(token: string | null) {
    session++
    accessToken = token
    refreshing = undefined
  }

  function expire() {
    setAccessToken(null)
    for (const notify of listeners) notify()
  }

  function refresh(): Promise<void> {
    if (refreshing) return refreshing
    const owner = session
    refreshing = request<AccessTokenResponse>('POST', '/auth/refresh', undefined, { auth: false })
      .then((result) => {
        if (typeof result?.accessToken !== 'string' || !result.accessToken.trim())
          throw new ApiError(401, { code: 'INVALID_REFRESH', message: 'نشست کاربری معتبر نیست.' })
        if (owner === session) {
          accessToken = result.accessToken
          tokenVersion++
        }
      })
      .catch((error: unknown) => {
        if (owner === session) expire()
        throw error
      })
      .finally(() => {
        if (owner === session) refreshing = undefined
      })
    return refreshing
  }

  async function request<T>(
    method: Method,
    path: string,
    data?: unknown,
    options: ApiRequestOptions = {},
  ): Promise<T> {
    if (!/^\/(?![\\/])/.test(path)) throw new Error('مسیر درخواست معتبر نیست.')
    const auth = options.auth !== false && !/^\/auth\/refresh\/?(?:[?#]|$)/.test(path)
    const headers = prepareHeaders(options)
    const body = prepareBody(data, headers)
    const owner = session
    const version = tokenVersion
    return withDeadline(options.signal, options.timeoutMs ?? defaultTimeout, async (signal) => {
      function send() {
        checkAbort(signal)
        const attempt = new Headers(headers)
        if (auth && accessToken) attempt.set('Authorization', 'Bearer ' + accessToken)
        return fetch(baseUrl + path, {
          method,
          headers: attempt,
          body,
          signal,
          credentials: 'include',
          redirect: 'error',
          cache: 'no-store',
        })
      }
      let response = await send()
      checkAbort(signal)
      if (auth && response.status === 401 && session === owner) {
        // A late 401 may refer to a token another request has already renewed.
        if (version === tokenVersion) await refresh()
        if (session === owner) {
          response = await send()
          if (response.status === 401 && session === owner) expire()
        }
      }
      return parseResponse<T>(response, options.responseType === 'blob')
    })
  }

  function write(method: Method) {
    return <T = void>(path: string, data?: unknown, options?: ApiRequestOptions) =>
      request<T>(method, path, data, options)
  }

  return {
    get: <T>(path: string, options?: ApiRequestOptions) => request<T>('GET', path, undefined, options),
    post: write('POST'),
    put: write('PUT'),
    patch: write('PATCH'),
    delete: write('DELETE'),
    upload: <T>(path: string, form: FormData, options?: ApiRequestOptions) =>
      request<T>('POST', path, form, options),
    download: (path: string, options?: ApiRequestOptions) =>
      request<Blob>('GET', path, undefined, { ...options, responseType: 'blob' }),
    refresh,
    getAccessToken: () => accessToken,
    setAccessToken,
    onSessionExpired(callback: () => void) {
      listeners.add(callback)
      return () => {
        listeners.delete(callback)
      }
    },
  }
}

export const apiClient = createApiClient(apiBaseUrl)
