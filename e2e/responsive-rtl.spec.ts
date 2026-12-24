import { test, expect } from './fixtures'
import { login } from './helpers/auth'
import { button, checkLayout } from './helpers/assertions'

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`RTL, local assets and navigation at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await login(page, 'pm')
    const navigation = page.getByRole('navigation', { name: 'منوی اصلی' })
    for (const [path, content] of [
      ['./', 'پیشرفت فیزیکی کل'],
      ['daily', 'امروز'],
      ['warehouse', 'مرکز هشدارها'],
      ['reviews', 'کارتابل تأیید گزارش کار'],
      ['statements', 'خروجی اکسل صورت‌وضعیت'],
    ] as const) {
      await page.goto(path)
      await expect(page).toHaveURL(path === './' ? 'dashboard' : path)
      await expect(page.locator('main').getByText(content, { exact: true }).first()).toBeVisible()
      await expect(button(page, 'تغییر نقش')).toHaveCount(0)
      await checkLayout(page)
      if (viewport.width === 390) {
        await expect(navigation).toBeHidden()
        await button(page, 'منو').click()
        await expect(navigation).toBeInViewport()
        await checkLayout(page)
        if (path === 'statements') {
          await navigation.getByRole('link', { name: 'داشبورد مدیر پروژه' }).click()
          await expect(page).toHaveURL('dashboard')
        } else {
          await button(page, 'تغییر وضعیت منو').click()
        }
        await expect(navigation).toBeHidden()
      } else {
        await expect(navigation).toBeVisible()
        await expect(button(page, 'منو')).toBeHidden()
      }
    }
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.fonts).some(
            (face) => face.family.includes('Vazirmatn') && face.status === 'loaded',
          ),
        ),
      )
      .toBe(true)
    await expect
      .poll(() => page.getByAltText('مهرگان').evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0)
  })
}

test('project wizard and profile load local assets under the configured base', async ({ page }) => {
  await login(page, 'pm')
  await page.goto('project')
  await expect(button(page, 'مرحله بعد')).toBeVisible()
  await page.goto('profile')
  await expect(button(page, 'ذخیره تغییرات پروفایل')).toBeVisible()
})
