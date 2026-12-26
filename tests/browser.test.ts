import { afterEach, expect, it, vi } from 'vitest'
import { uuid } from '../src/utils/crypto'
import { copyText } from '../src/utils/clipboard'
import { cloneData, hasOwn, openChannel } from '../src/utils/browser'
import { hashPassword } from '../src/utils/password'
import { mediaSrc, validUploadUrl } from '../src/services/mediaUrl'

afterEach(() => vi.unstubAllGlobals())

it.each(['http', 'legacy'])('creates unique v4 IDs without randomUUID on %s', (context) => {
  const fill = vi.fn((bytes: Uint8Array<ArrayBuffer>) => webCrypto.getRandomValues(bytes))
  const webCrypto = globalThis.crypto
  vi.stubGlobal('crypto', context === 'http' ? { getRandomValues: fill } : undefined)
  const ids = new Set(Array.from({ length: 512 }, uuid))
  expect(ids.size).toBe(512)
  for (const id of ids) expect(id).toMatch(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-)4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
  expect(fill).toHaveBeenCalledTimes(context === 'http' ? 512 : 0)
})

it('matches native password hashing without subtle', async () => {
  const original = await hashPassword('test مهرگان', 'salt')
  vi.stubGlobal('crypto', {})
  expect(await hashPassword('test مهرگان', 'salt')).toEqual(original)
})

it.each([true, false])('copies inside the active dialog and cleans up even on failure (%s)', async (ok) => {
  const field = { value: '', style: {}, focus: vi.fn(), select: vi.fn(), setSelectionRange: vi.fn(), remove: vi.fn() }
  const dialog = { appendChild: vi.fn() }
  const execCommand = vi.fn(() => {
    if (!ok) throw new Error('blocked')
    return true
  })
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('isSecureContext', false)
  vi.stubGlobal('document', { activeElement: { closest: () => dialog }, createElement: () => field, execCommand })
  expect(await copyText('demo')).toBe(ok)
  expect(dialog.appendChild).toHaveBeenCalledWith(field)
  expect(field.value).toBe('demo')
  expect(field.select).toHaveBeenCalledOnce()
  expect(execCommand).toHaveBeenCalledWith('copy')
  expect(field.remove).toHaveBeenCalledOnce()
})

it('uses native clipboard on secure origins', async () => {
  const writeText = vi.fn()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  vi.stubGlobal('isSecureContext', true)
  expect(await copyText('demo')).toBe(true)
  expect(writeText).toHaveBeenCalledWith('demo')
})

it('handles missing clone and blocked channels without accepting inherited keys', () => {
  vi.stubGlobal('structuredClone', undefined)
  vi.stubGlobal('BroadcastChannel', class { constructor() { throw new Error('blocked') } })
  expect(openChannel('test')).toBeUndefined()
  const row = { ids: ['1'] }
  expect(cloneData(row).ids).not.toBe(row.ids)
  expect(cloneData(undefined)).toBeUndefined()
  expect(hasOwn(row, 'constructor')).toBe(false)
})

it('resolves seeded and legacy media against the API origin only for display', () => {
  const path = '/api/v1/media/00000000-0000-4000-8000-000000000001'
  expect(validUploadUrl(path)).toBe(true)
  expect(mediaSrc(path, '/api/v1')).toBe(path)
  expect(mediaSrc('http://localhost:3000' + path, '/api/v1')).toBe(path)
  expect(mediaSrc(path, 'http://192.168.1.10:3000/api/v1')).toBe('http://192.168.1.10:3000' + path)
  expect(validUploadUrl('https://cdn.test/photo')).toBe(true)
  for (const url of [path + '/../secret', '//evil.test', 'https://user@evil.test', 'http://evil.test', 'https://['])
    expect(validUploadUrl(url)).toBe(false)
})
