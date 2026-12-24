import { readFile, readdir } from 'node:fs/promises'
import type { Snapshot } from '../src/types/backup'
import { test, expect } from './fixtures'
import { landing, login, type Account } from './helpers/auth'
import { button } from './helpers/assertions'
import { snapshot } from './helpers/demo'

for (const account of Object.keys(landing) as Account[]) {
  test(`${account} lands on its permitted workspace`, async ({ page }) => {
    await login(page, account)
    await page.goto('./')
    await expect(page).toHaveURL(landing[account])
    if (account !== 'admin') {
      await page.goto('settings')
      await expect(page).toHaveURL(landing[account])
      await expect(page.getByRole('link', { name: 'تنظیمات سامانه' })).toHaveCount(0)
    }
    await button(page, 'خروج از حساب').click()
    await expect(page).toHaveURL('login')
    await page.goto('settings')
    await expect(page).toHaveURL(
      (url) => url.pathname.endsWith('/login') && url.searchParams.get('redirect') === '/settings',
    )
    await expect(button(page, /ورود سریع دمو/)).toHaveCount(0)
  })
}

test('production excludes demo controls and rejects invalid login', async ({ page }) => {
  const assets = await readdir('dist/assets')
  expect(assets.filter((name) => /DevRoleSwitcher|DevQuickLogin/.test(name))).toEqual([])
  await page.goto('login')
  await page.getByPlaceholder('admin').fill('pm')
  await page.locator('input[type=password]').fill('invalid-demo-password')
  await button(page, 'ورود به سامانه').click()
  await expect(page.getByText('نام کاربری یا رمز عبور نادرست است.')).toBeVisible()
  await expect(page).toHaveURL('login')
  await expect(button(page, /ورود سریع دمو/)).toHaveCount(0)
})

test('restore only WBS from a downloaded two-domain backup', async ({ page }) => {
  await login(page, 'admin')
  await button(page, 'پشتیبان‌گیری و بازیابی موردی').click()
  await button(page, 'لغو انتخاب همه').click()
  const wbs = page.getByRole('checkbox', { name: /ساختار شکست مادر/ })
  await wbs.check()
  await page.getByRole('checkbox', { name: /پروژه‌ها و گانت/ }).check()
  await button(page, 'تهیه پشتیبان دستی').click()
  const download = page.waitForEvent('download')
  await button(page, 'دانلود JSON').click()
  const backup: Snapshot = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(backup.domains.sort()).toEqual(['projects', 'wbs'])
  expect(Object.keys(backup.data).sort()).toEqual([
    'dependencies',
    'links',
    'projects',
    'schedule',
    'tasks',
    'wbs',
  ])
  const before = await snapshot(page)
  backup.data.wbs![0]!.name = 'فصل بازیابی شده'
  backup.data.projects![0]!.name = 'پروژه جایگزین'
  await page.locator('input[accept*="json"]').setInputFiles({
    name: 'selective.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  })
  await expect(page.getByLabel('نسخه پشتیبان مرجع')).toHaveValue('file')
  await expect(wbs).not.toBeChecked()
  await wbs.check()
  await button(page, /بازیابی موارد انتخاب/).click()
  await button(page, 'تأیید و بازیابی').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  const after = await snapshot(page)
  expect(after.wbs[0]!.name).toBe('فصل بازیابی شده')
  expect(after.projects).toEqual(before.projects)
  expect(after.tasks).toEqual(before.tasks)
  expect(after.transactions).toEqual(before.transactions)
})
