import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, createApiClient } from '../src/services/apiClient'
import { parseConfig } from '../src/services/config'

const base = 'https://example.test/api'
const unauthorized = () =>
  Response.json({ code: 'UNAUTHORIZED', message: 'نشست معتبر نیست.' }, { status: 401 })
const fresh = () => Response.json({ accessToken: 'fresh' })

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal('fetch', fetch)
  const client = createApiClient(base)
  client.setAccessToken('previous')
  const redirect = vi.fn()
  client.onSessionExpired(() => redirect('/login'))
  return { client, fetch, redirect }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('data source configuration', () => {
  it('defaults to mock and requires an explicit, valid API URL in api mode', () => {
    expect(parseConfig({}).dataSource).toBe('mock')
    expect(parseConfig({ VITE_API_BASE_URL: base }).dataSource).toBe('mock')
    expect(parseConfig({ VITE_DATA_SOURCE: 'mock' }).dataSource).toBe('mock')
    expect(parseConfig({ VITE_DATA_SOURCE: 'api', VITE_API_BASE_URL: base + '/' })).toEqual({
      dataSource: 'api',
      apiBaseUrl: base,
      wsUrl: '',
    })
    expect(
      parseConfig({
        VITE_DATA_SOURCE: 'api',
        VITE_API_BASE_URL: '/api/v1/',
        VITE_WS_URL: 'wss://example.test/events',
      }),
    ).toEqual({ dataSource: 'api', apiBaseUrl: '/api/v1', wsUrl: 'wss://example.test/events' })
    expect(() => parseConfig({ VITE_DATA_SOURCE: 'fake' })).toThrow('VITE_DATA_SOURCE')
    for (const url of ['', ' ', '//example.test', 'data:text/plain', 'https://user:pass@host']) {
      expect(() => parseConfig({ VITE_DATA_SOURCE: 'api', VITE_API_BASE_URL: url })).toThrow(
        'VITE_API_BASE_URL',
      )
    }
    expect(() =>
      parseConfig({
        VITE_DATA_SOURCE: 'api',
        VITE_API_BASE_URL: base,
        VITE_WS_URL: 'https://example.test',
      }),
    ).toThrow('VITE_WS_URL')
  })
})

describe('fetch API authentication', () => {
  it('shares one cookie-only refresh and preserves a mutation through exactly one replay', async () => {
    const storage = { getItem: vi.fn(), setItem: vi.fn() }
    vi.stubGlobal('localStorage', storage)
    const { client, fetch, redirect } = setup()
    const caller = new AbortController()
    const data = { amountRial: 120, lines: [{ revision: 0 }] }
    const original = JSON.stringify(data)
    fetch
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(fresh())
      .mockImplementation(async () => Response.json({ ok: true }))
    const job = Promise.all([
      client.post('/deliver', data, { signal: caller.signal, revision: 0, idempotencyKey: 'key-7' }),
      client.get('/users'),
    ])
    data.lines[0]!.revision = 6
    expect(await job).toEqual([{ ok: true }, { ok: true }])
    const requests = fetch.mock.calls
    expect(requests).toHaveLength(5)
    expect(requests.filter(([url]) => url === base + '/auth/refresh')).toHaveLength(1)
    const refresh = requests[2]![1]!
    expect(refresh).toMatchObject({ method: 'POST', credentials: 'include', body: null })
    expect(new Headers(refresh.headers).has('Authorization')).toBe(false)
    const attempts = requests.filter(([url]) => url === base + '/deliver').map(([, init]) => init!)
    expect(attempts).toHaveLength(2)
    for (const [i, init] of attempts.entries()) {
      const headers = new Headers(init.headers)
      expect(headers.get('Authorization')).toBe(i ? 'Bearer fresh' : 'Bearer previous')
      expect(headers.get('Idempotency-Key')).toBe('key-7')
      expect(headers.get('If-Match')).toBe('"0"')
      expect(init.signal).toBe(attempts[0]!.signal)
      expect(init.body).toBe(original)
    }
    expect(redirect).not.toHaveBeenCalled()
    expect(storage.getItem).not.toHaveBeenCalled()
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('replays a delayed 401 without renewing the already refreshed token', async () => {
    const { client, fetch } = setup()
    const delayed = deferred<Response>()
    fetch
      .mockReturnValueOnce(delayed.promise)
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(fresh())
      .mockImplementation(async () => Response.json(true))
    const late = client.get('/late')
    await client.get('/immediate')
    delayed.resolve(unauthorized())
    await expect(late).resolves.toBe(true)
    expect(fetch.mock.calls.filter(([url]) => url === base + '/auth/refresh')).toHaveLength(1)
  })

  it('clears the token and redirects once on concurrent refresh failure without recursion', async () => {
    const { client, fetch, redirect } = setup()
    fetch.mockImplementation(async () => unauthorized())
    const results = await Promise.allSettled([client.get('/a'), client.get('/b')])
    for (const result of results)
      expect(result).toMatchObject({ status: 'rejected', reason: { status: 401 } })
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/login')
    expect(client.getAccessToken()).toBeNull()
  })

  it('does not refresh login failures or intercept the refresh endpoint itself', async () => {
    const { client, fetch, redirect } = setup()
    fetch.mockImplementation(async () => unauthorized())
    await expect(client.post('/auth/login', {}, { auth: false })).rejects.toMatchObject({ status: 401 })
    await expect(client.post('/auth/refresh')).rejects.toMatchObject({ status: 401 })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(redirect).not.toHaveBeenCalled()
  })

  it('stops after the single replay if the new token is rejected', async () => {
    const { client, fetch, redirect } = setup()
    fetch
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(fresh())
      .mockResolvedValueOnce(unauthorized())
    await expect(client.get('/restricted')).rejects.toMatchObject({ status: 401 })
    expect(redirect).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('cannot replay an old operation into a new login during refresh', async () => {
    const { client, fetch, redirect } = setup()
    fetch.mockResolvedValueOnce(unauthorized()).mockImplementationOnce(async () => {
      client.setAccessToken('next-user')
      return fresh()
    })
    await expect(client.delete('/user/3')).rejects.toMatchObject({ status: 401 })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(client.getAccessToken()).toBe('next-user')
    expect(redirect).not.toHaveBeenCalled()
  })

  it('cancels a caller during refresh while another caller completes normally', async () => {
    const { client, fetch } = setup()
    const caller = new AbortController()
    const delayed = deferred<Response>()
    const started = deferred<void>()
    fetch
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(unauthorized())
      .mockImplementationOnce(() => {
        started.resolve()
        return delayed.promise
      })
      .mockResolvedValueOnce(Response.json(true))
    const cancelled = client.patch('/a', {}, { signal: caller.signal })
    const other = client.get('/b')
    await started.promise
    caller.abort()
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
    delayed.resolve(fresh())
    await expect(other).resolves.toBe(true)
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      base + '/a',
      base + '/b',
      base + '/auth/refresh',
      base + '/b',
    ])
  })
})

describe('response handling', () => {
  it.each([400, 403, 404, 409, 422, 429, 503])(
    'preserves Persian error details on HTTP %i',
    async (status) => {
      const { client, fetch } = setup()
      const envelope = {
        code: 'INVALID',
        message: 'اطلاعات واردشده معتبر نیست.',
        fieldErrors: { amount: ['مبلغ را بررسی کنید.'] },
        details: { revision: 9 },
      }
      fetch.mockResolvedValueOnce(Response.json(envelope, { status }))
      const result = client.put('/items', {})
      await expect(result).rejects.toBeInstanceOf(ApiError)
      await expect(result).rejects.toMatchObject({ status, ...envelope })
      expect(fetch).toHaveBeenCalledOnce()
    },
  )

  it('reports the network and timeout failures in Persian and aborts the underlying operation', async () => {
    vi.useFakeTimers()
    const { client, fetch } = setup()
    fetch.mockRejectedValueOnce(new TypeError('fetch failed'))
    await expect(client.get('/offline')).rejects.toMatchObject({
      status: 0,
      code: 'OFFLINE',
      message: expect.stringContaining('اتصال'),
    })
    fetch.mockReturnValueOnce(new Promise(() => {}))
    const result = expect(client.get('/slow', { timeoutMs: 42 })).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
      message: expect.stringContaining('زمان انتظار'),
    })
    await vi.advanceTimersByTimeAsync(42)
    await result
    expect(fetch.mock.calls[1]![1]!.signal?.aborted).toBe(true)
  })

  it('replays multipart fields and the file with identical headers, signal and content', async () => {
    const { client, fetch } = setup()
    const form = new FormData()
    form.append('file', new Blob(['image'], { type: 'image/webp' }), 'site.webp')
    form.append('tag', 'A')
    form.append('tag', 'B')
    const caller = new AbortController()
    fetch
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(fresh())
      .mockResolvedValueOnce(Response.json({ url: 'https://media.test/site.webp' }))
    const job = client.upload('/media', form, {
      signal: caller.signal,
      idempotencyKey: 'photo',
      revision: '"v6"',
    })
    form.delete('file')
    form.delete('tag')
    await expect(job).resolves.toMatchObject({ url: 'https://media.test/site.webp' })
    const first = fetch.mock.calls[0]![1]!
    const replay = fetch.mock.calls[2]![1]!
    for (const attempt of [first, replay]) {
      const headers = new Headers(attempt.headers)
      expect(headers.has('Content-Type')).toBe(false)
      expect(headers.get('Idempotency-Key')).toBe('photo')
      expect(headers.get('If-Match')).toBe('"v6"')
      expect(attempt.signal).toBe(first.signal)
      expect(attempt.body).toBeInstanceOf(FormData)
      const fields = attempt.body as FormData
      expect(fields.getAll('tag')).toEqual(['A', 'B'])
      const file = fields.get('file') as File
      expect(file.name).toBe('site.webp')
      expect(await file.text()).toBe('image')
    }
  })

  it('downloads xlsx blobs via GET or POST and accepts a 204 mutation', async () => {
    const { client, fetch } = setup()
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    fetch
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockImplementation(async () => new Response('xlsx', { headers: { 'Content-Type': type } }))
    await expect(client.delete('/items/2')).resolves.toBeUndefined()
    const files = [
      await client.download('/export'),
      await client.post<Blob>('/export', {}, { responseType: 'blob' }),
    ]
    for (const file of files) {
      expect(file.type).toBe(type)
      expect(await file.text()).toBe('xlsx')
    }
  })
})
