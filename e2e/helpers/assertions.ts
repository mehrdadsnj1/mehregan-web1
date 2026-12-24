import { expect, type Locator, type Page } from '@playwright/test'

export const button = (parent: Page | Locator, name: string | RegExp) =>
  parent.getByRole('button', { name, exact: typeof name === 'string' })

export async function checkLayout(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('main')).toHaveCSS('font-variant-numeric', 'tabular-nums')
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width)
}
