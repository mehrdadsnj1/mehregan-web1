import { test, expect } from './fixtures'
import { login, operator } from './helpers/auth'
import { button } from './helpers/assertions'
import { panelShortage, snapshot } from './helpers/demo'

test('only allocated checkout unlocks the 3A ceiling in the open supervisor tab', async ({ page }) => {
  await login(page, 'warehouse')
  await panelShortage(page)
  const daily = await operator(page, 'supervisor')
  await daily.getByLabel('فیلتر واحد').selectOption('3A')
  const ceiling = daily.getByRole('article').filter({ hasText: 'کناف‌کاری' })
  await expect(ceiling).toContainText('قفل‌شده (انبار)')
  const alert = page.locator('#alerts article').filter({ hasText: /۳A.*کناف‌کاری/ })
  await expect(alert).toContainText('کسری ۱۵ برگ')
  await button(alert, 'ثبت درخواست خرید').click()
  await expect(page.getByLabel('مقدار درخواست')).toHaveValue('۱۵')
  await button(page, 'ثبت و ارسال به مدیر پروژه').click()
  await expect(alert).toContainText('در انتظار تأیید')

  const pm = await operator(page, 'pm')
  await pm.goto('purchases')
  await button(pm, /پنل گچی.*۳A/).click()
  await button(pm, 'تأیید و ارجاع به بازرگانی').click()
  await expect(alert).toContainText('در حال خرید')

  const buyer = await operator(page, 'procurement')
  await button(buyer, /پنل گچی.*۳A/).click()
  await buyer.getByLabel(/فروشنده/).fill('مصالح البرز')
  await buyer.getByLabel(/شماره فاکتور/).fill('INV-42')
  await buyer.getByLabel('قیمت واحد (ریال)').fill('250000')
  await buyer.getByLabel('تحویل پیش‌بینی‌شده').fill('1405/1/26')
  await button(buyer, 'ثبت خرید و ارسال به کارگاه').click()
  await expect(alert).toContainText('در راه کارگاه')

  const modal = page.getByRole('dialog')
  await button(page, 'ثبت ورود به انبار').click()
  await button(modal, 'تحویل از درخواست خرید در راه').click()
  const request = (await snapshot(page)).purchases.find(
    (p) => p.status === 'sent' && p.items[0].itemId === 'panel',
  )!
  await modal.getByLabel('درخواست در راه').selectOption(request.id)
  await button(modal, 'ثبت تحویل به انبار').click()
  await expect(modal).toHaveCount(0)
  const db = await snapshot(page)
  const receipts = db.transactions.filter((tx) => tx.type === 'IN' && tx.purchaseRequestId === request.id)
  expect(receipts).toHaveLength(1)
  expect(db.purchases.find((p) => p.id === request.id)).toMatchObject({
    status: 'received',
    receiptTransactionIds: [receipts[0]!.id],
  })
  expect(db.items.find((item) => item.id === 'panel')?.onHand).toBe(15)
  await button(ceiling, 'جزئیات قفل و پیش‌نویس').click()
  const complete = daily.getByRole('switch', { name: 'تکمیل فعالیت' })
  await expect(complete).toBeDisabled()
  await expect(button(daily, /ارسال کل گزارش/)).toBeDisabled()

  await button(page, 'ثبت خروج از انبار به کارگاه').click()
  await modal.getByLabel('کالا').selectOption('panel')
  await modal.getByLabel('مقدار خروج').fill('15')
  await modal.getByLabel('طبقه و واحد').selectOption({ label: 'طبقه ۳ · واحد ۳A' })
  await modal.getByLabel('فعالیت برنامه‌ریزی‌شده یا مازاد').selectOption(request.taskId!)
  await modal.getByLabel(/تحویل‌گیرنده/).fill('سقف نو')
  await button(modal, 'ثبت خروج و تخصیص').click()
  await expect(modal).toHaveCount(0)
  await expect(complete).toBeEnabled()
  await expect(button(daily, /ارسال کل گزارش/)).toBeEnabled()
  await button(daily, 'بستن').click()
  await expect(ceiling).toContainText('خروج مصالح از انبار تأیید شد')
  await expect(ceiling).not.toContainText('قفل‌شده')
})
