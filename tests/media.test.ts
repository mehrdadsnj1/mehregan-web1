import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiClient } from '../src/services/apiClient'
import { compress } from '../src/services/media'

const config = vi.hoisted(() => ({ isApi: false, apiBaseUrl: 'https://api.test' }))
vi.mock('../src/services/config', () => config)

const input = new File(['image'], 'photo.jpg', { type: 'image/jpeg' })
const close = vi.fn()
const compressed = new Blob(['output'], { type: 'image/webp' })
const canvas = {
  width: 0,
  height: 0,
  getContext: () => ({ drawImage: vi.fn() }),
  toBlob: vi.fn((done: BlobCallback) => done(compressed)),
  toDataURL: vi.fn(() => 'data:image/webp;base64,ZW1ibGVt'),
}
beforeEach(() => {
  config.isApi = true
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1920, height: 960, close }))
  vi.stubGlobal('document', { createElement: () => canvas })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

it('keeps bounded Data URLs local in mock mode', async () => {
  config.isApi = false
  const upload = vi.spyOn(apiClient, 'upload')
  await expect(compress(input, 'avatarUrl')).resolves.toBe('data:image/webp;base64,ZW1ibGVt')
  expect(canvas).toMatchObject({ width: 256, height: 128 })
  expect(canvas.toBlob).not.toHaveBeenCalled()
  expect(upload).not.toHaveBeenCalled()
  expect(close).toHaveBeenCalledOnce()
})

it.each([
  ['sitePhoto', 960, 480],
  ['signatureUrl', 400, 200],
  ['avatarUrl', 256, 128],
] as const)('uploads only the resized %s blob with an idempotency key', async (kind, width, height) => {
  const url = 'https://storage.test/media/123.webp'
  const upload = vi.spyOn(apiClient, 'upload').mockResolvedValue({ url })
  canvas.toBlob.mockImplementationOnce((done) =>
    done(new Blob([new Uint8Array(120000)], { type: 'image/webp' })),
  )
  await expect(compress(input, kind)).resolves.toBe(url)
  expect(canvas).toMatchObject({ width, height })
  expect(canvas.toDataURL).not.toHaveBeenCalled()
  expect(canvas.toBlob).toHaveBeenCalledTimes(2)
  expect(upload).toHaveBeenCalledOnce()
  const [path, form, options] = upload.mock.calls[0]!
  expect(path).toBe('/media')
  expect(options?.idempotencyKey).toBeTruthy()
  expect(form.get('kind')).toBe(kind)
  expect(form.get('file')).toMatchObject({ type: 'image/webp', name: 'image.webp' })
  expect(await (form.get('file') as File).text()).toBe('output')
  expect(close).toHaveBeenCalledOnce()
})

it('rejects invalid URLs and propagates upload failures without reverting to a Data URL', async () => {
  vi.spyOn(apiClient, 'upload')
    .mockResolvedValueOnce({ url: 'javascript:alert(1)' })
    .mockRejectedValueOnce(new Error('ارتباط برقرار نشد'))
  await expect(compress(input, 'sitePhoto')).rejects.toThrow('معتبر نیست')
  await expect(compress(input, 'sitePhoto')).rejects.toThrow('ارتباط برقرار نشد')
  expect(close).toHaveBeenCalledTimes(2)
  expect(canvas.toDataURL).not.toHaveBeenCalled()
})
