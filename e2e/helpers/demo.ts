import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import type { Database } from '../../src/services/mockDb'
import { fromWire } from '../../src/services/adapters/api/wire'

const key = 'mehregan.demo.v1'
const isApiE2e = process.env.VITE_DATA_SOURCE === 'api'
const backendDir = resolve(process.cwd(), '../mehrgan-back')

async function apiSnapshot(page: Page): Promise<Database> {
  const origin = new URL(page.url()).origin
  const apiBase = origin + '/api/v1'
  const loginRes = await fetch(apiBase + '/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ identity: 'pm', password: 'Mehregan@1405', remember: false }),
  })
  if (!loginRes.ok) throw new Error('E2E snapshot login failed: ' + loginRes.status)
  const { accessToken } = (await loginRes.json()) as { accessToken: string }
  const headers = { authorization: 'Bearer ' + accessToken, origin }

  async function fetchDomain<T>(path: string): Promise<T> {
    const res = await fetch(apiBase + path, { headers })
    if (!res.ok) throw new Error(`E2E snapshot GET ${path} failed: ${res.status}`)
    return fromWire<T>(await res.json())
  }

  const [wbs, projects, tasks, transactions, purchases, items] = await Promise.all([
    fetchDomain<Database['wbs']>('/wbs'),
    fetchDomain<Database['projects']>('/projects'),
    fetchDomain<Database['tasks']>('/tasks'),
    fetchDomain<Database['transactions']>('/warehouse/movements'),
    fetchDomain<Database['purchases']>('/purchases'),
    fetchDomain<Database['items']>('/inventory'),
  ])

  return { wbs, projects, tasks, transactions, purchases, items } as Database
}

export function snapshot(page: Page): Promise<Database> {
  if (isApiE2e) return apiSnapshot(page)
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key)
}

export async function panelShortage(page: Page) {
  if (isApiE2e) {
    execSync('npm run db:reset:e2e -- --panel-shortage', { cwd: backendDir, stdio: 'pipe' })
    await page.reload()
    return
  }
  const db = await snapshot(page)
  db.items.find((item) => item.id === 'panel')!.onHand = 0
  db.transactions = db.transactions.filter((tx) => tx.itemId !== 'panel')
  db.purchases = db.purchases.filter((p) => !p.items.some((item) => item.itemId === 'panel'))
  for (const purchase of db.purchases) delete purchase.code
  await page.evaluate(([key, json]) => localStorage.setItem(key, json), [key, JSON.stringify(db)] as const)
  await page.reload()
}
