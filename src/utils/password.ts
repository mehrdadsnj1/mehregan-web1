import { sha256 } from './sha256'

const HASH_ROUNDS = 64

async function sha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (subtle) {
    try {
      const digest = await subtle.digest('SHA-256', new TextEncoder().encode(input))
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
    } catch {
      // fall back to pure-JS SHA-256
    }
  }
  return sha256(input)
}

export function createSalt(bytes = 16): string {
  const arr = new Uint8Array(bytes)
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(arr)
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function hashPasswordSync(password: string, salt: string): string {
  let acc = `${salt}:${password}`
  for (let i = 0; i < HASH_ROUNDS; i++) {
    acc = sha256(`${salt}:${acc}`)
  }
  return `sha256$${HASH_ROUNDS}$${acc}`
}

export async function hashPassword(password: string, salt = createSalt()): Promise<{ hash: string; salt: string }> {
  let acc = `${salt}:${password}`
  for (let i = 0; i < HASH_ROUNDS; i++) {
    acc = await sha256Hex(`${salt}:${acc}`)
  }
  return { hash: `sha256$${HASH_ROUNDS}$${acc}`, salt }
}

export async function verifyPassword(password: string, salt: string | undefined, expectedHash: string | undefined) {
  if (!salt || !expectedHash) return false
  const { hash } = await hashPassword(password, salt)
  if (hash.length !== expectedHash.length) return false
  let diff = 0
  for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ expectedHash.charCodeAt(i)
  return diff === 0
}

export function generateSecurePassword(length = 12): string {
  const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '@#$%&*!']
  const all = groups.join('')
  const rand = (max: number) => {
    if (globalThis.crypto?.getRandomValues) {
      const buf = new Uint32Array(1)
      globalThis.crypto.getRandomValues(buf)
      return buf[0]! % max
    }
    return Math.floor(Math.random() * max)
  }
  const chars = groups.map((g) => g[rand(g.length)]!)
  while (chars.length < Math.max(length, 8)) chars.push(all[rand(all.length)]!)
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[chars[i], chars[j]] = [chars[j]!, chars[i]!]
  }
  return chars.join('')
}
