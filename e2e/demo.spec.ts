import { test, expect } from './fixtures'
import { login } from './helpers/auth'
import { button } from './helpers/assertions'

test('hosted demo switches roles and retains the role across reload', async ({ page }) => {
  await login(page, 'pm')
  await button(page, 'تغییر نقش').click()
  await button(page, 'انباردار').click()
  await expect(page).toHaveURL('warehouse')
  await page.reload()
  await expect(button(page, 'ثبت ورود به انبار')).toBeVisible()
  await button(page, 'خروج از حساب').click()
  await expect(page).toHaveURL('login')
  await expect(button(page, /ورود سریع دمو/)).toHaveCount(0)
})
