import type { Page } from '@playwright/test'
import type { Database } from '../../src/services/mockDb'

const key = 'mehregan.demo.v1'
export function snapshot(page: Page): Promise<Database> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key)
}

export async function panelShortage(page: Page) {
  const db = await snapshot(page)
  db.items.find((item) => item.id === 'panel')!.onHand = 0
  db.transactions = db.transactions.filter((tx) => tx.itemId !== 'panel')
  db.purchases = db.purchases.filter((p) => !p.items.some((item) => item.itemId === 'panel'))
  for (const purchase of db.purchases) delete purchase.code
  await page.evaluate(([key, json]) => localStorage.setItem(key, json), [key, JSON.stringify(db)] as const)
  await page.reload()
}
