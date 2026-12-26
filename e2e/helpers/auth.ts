import { expect, type Page } from '@playwright/test'
import { registerChildContext } from '../fixtures'

const isApiE2e = process.env.VITE_DATA_SOURCE === 'api'

export const landing = {
  admin: 'settings',
  pm: 'dashboard',
  control: 'gantt',
  exec: 'reviews',
  supervisor: 'daily',
  warehouse: 'warehouse',
  procurement: 'purchases',
  technical: 'statements',
}
export type Account = keyof typeof landing

export async function login(page: Page, account: Account) {
  await page.goto('login')
  await page.getByPlaceholder('admin').fill(account)
  await page.locator('input[type=password]').fill('Mehregan@1405')
  // Tab-local sessions let different operators share one project's live data.
  await page.getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: 'ورود به سامانه' }).click()
  await expect(page).toHaveURL(landing[account])
  await expect(page.locator('main')).not.toBeEmpty()
}

export async function operator(page: Page, account: Account) {
  if (isApiE2e) {
    const parent = page.context()
    const baseURL = new URL('./', page.url()).toString()
    const viewport = page.viewportSize() ?? { width: 1440, height: 900 }
    const child = await parent.browser()!.newContext({ baseURL, viewport })
    registerChildContext(parent, child)
    const tab = await child.newPage()
    await login(tab, account)
    return tab
  }
  const tab = await page.context().newPage()
  await login(tab, account)
  return tab
}
