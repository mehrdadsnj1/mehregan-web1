import { apiBaseUrl } from './config'

const mediaPath = /^\/api\/v1\/media\/[\w-]+$/
const legacyOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1):\d+(?=\/api\/v1\/media\/)/

export function validUploadUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (mediaPath.test(value)) return true
  if (!value.startsWith('https://')) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

// Keep the stored URL unchanged for ownership checks when saving a record.
export function mediaSrc(value: string, base = apiBaseUrl) {
  const path = value.replace(legacyOrigin, '')
  if (!mediaPath.test(path)) return value
  return /^https?:\/\//i.test(base) ? new URL(path, base).href : path
}
