import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMediaSrc } from '../src/composables/useMediaSrc'
import { apiClient } from '../src/services/apiClient'

const config = vi.hoisted(() => ({ isApi: true, apiBaseUrl: '/api/v1' }))
vi.mock('../src/services/config', () => config)

const origin = 'https://mehreganpars.ir'
const path = '/api/v1/media/00000000-0000-4000-8000-000000000001'
const blob = new Blob(['image'], { type: 'image/png' })

beforeEach(() => {
  config.isApi = true
  vi.stubGlobal('window', { location: { origin } })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:private')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})

afterEach(() => {
  apiClient.setAccessToken(null)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([path, origin + path, 'http://localhost:3000' + path])(
  'uses the API token for %s and revokes the Blob URL on unmount',
  async (source) => {
    apiClient.setAccessToken('test-token')
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(blob))
    vi.stubGlobal('fetch', fetch)
    const scope = effectScope()
    const src = scope.run(() => useMediaSrc(() => source))!
    await vi.waitFor(() => expect(src.value).toBe('blob:private'))
    expect(fetch).toHaveBeenCalledOnce()
    const [url, options] = fetch.mock.calls[0]!
    expect(url).toBe(path)
    expect(new Headers(options.headers).get('authorization')).toBe('Bearer test-token')
    scope.stop()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:private')
  },
)

it('cancels the previous request and never sends credentials to a foreign origin', async () => {
  let complete!: (value: Blob) => void
  const download = vi.spyOn(apiClient, 'download').mockReturnValue(new Promise((done) => (complete = done)))
  const input = ref(path)
  const scope = effectScope()
  const src = scope.run(() => useMediaSrc(() => input.value))!
  input.value = 'https://cdn.test' + path
  await nextTick()
  expect(download.mock.calls[0]![1]?.signal?.aborted).toBe(true)
  complete(blob)
  await nextTick()
  expect(download).toHaveBeenCalledOnce()
  expect(src.value).toBe(input.value)
  expect(URL.createObjectURL).not.toHaveBeenCalled()
  scope.stop()
})

it('never falls back to a public image URL on access denial', async () => {
  const download = vi.spyOn(apiClient, 'download').mockRejectedValue(new Error('Forbidden'))
  const scope = effectScope()
  const src = scope.run(() => useMediaSrc(() => path))!
  await nextTick()
  expect(download).toHaveBeenCalledOnce()
  expect(src.value).toBeUndefined()
  scope.stop()
})

it('preserves local demo images without fetching them', () => {
  config.isApi = false
  const source = 'data:image/png;base64,AA=='
  const download = vi.spyOn(apiClient, 'download')
  const scope = effectScope()
  expect(scope.run(() => useMediaSrc(() => source))!.value).toBe(source)
  expect(download).not.toHaveBeenCalled()
  scope.stop()
})
