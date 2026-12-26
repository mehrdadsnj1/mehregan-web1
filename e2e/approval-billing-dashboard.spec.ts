import { readFile } from 'node:fs/promises'
import ExcelJS from 'exceljs'
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { login, operator } from './helpers/auth'
import { button } from './helpers/assertions'

const remark = 'شرح عملیات دیوارچینی را تکمیل کنید'
const decision = 'کسر بابت اختلاف تعداد بلوک تحویلی'
const today = /۱۴۰۵\/۱\/۲۶.*ارسال‌کننده/
const line = (page: Page) => page.getByRole('row').filter({ hasText: 'واحد ۲A' })

async function submitAndRevise(site: Page) {
  await button(site, 'ویرایش پیش‌نویس').click()
  await site.getByLabel('مقدار کار امروز').fill('25')
  await site.getByLabel('مصرف بلوک سبک').fill('250')
  await site.getByRole('switch', { name: 'تکمیل فعالیت' }).click()
  await button(site, /ارسال کل گزارش/).click()
  await expect(site.getByRole('dialog')).toHaveCount(0)

  const exec = await operator(site, 'exec')
  await button(exec, today).click()
  await exec.getByLabel(/علت برگشت گزارش/).fill(remark)
  await button(exec, 'برگشت جهت اصلاح').click()
  await expect(site.locator('main')).toContainText(remark)
  await button(site, 'ویرایش پیش‌نویس').click()
  await site.getByLabel('شرح عملیات امروز').fill('اجرای کامل دیوار پذیرایی و راهرو')
  await button(site, /ارسال کل گزارش/).click()
  await expect(site.getByRole('dialog')).toHaveCount(0)
  await button(exec, today).click()
  await button(exec, 'تأیید میدانی و ارسال به کنترل پروژه').click()
  await expect(site.locator('main')).toContainText('در انتظار کنترل پروژه')
}

async function resolveVariance(pm: Page) {
  await pm.goto('reviews')
  await button(pm, /پایش مغایرت مصالح/).click()
  await button(line(pm), 'ثبت تصمیم').click()
  const modal = pm.getByRole('dialog')
  await modal.getByRole('combobox').selectOption('deductFromStatement')
  await modal.getByLabel(/توضیح تصمیم/).fill(decision)
  await button(modal, 'ثبت تصمیم مدیر پروژه').click()
  await expect(line(pm)).toContainText('کسر از صورت‌وضعیت پیمانکار')
}

async function recordAsBuilt(office: Page) {
  await expect(office.getByRole('article')).toContainText(decision)
  await button(line(office), 'ثبت برداشت').click()
  await office.getByLabel('مقدار برداشت واقعی').fill('24')
  await office.getByLabel(/تاریخ برداشت/).fill('۱۴۰۵/۱/۲۶')
  await office.getByLabel(/شماره برگه/).fill('AB-2A')
  await button(office, 'ذخیره برداشت واقعی دفتر فنی').click()
  await expect(line(office)).toContainText('AB-2A')
  await office.getByLabel('مبلغ کسر (ریال)').fill('1000000')
  await button(office, 'تأیید مبلغ کسر').click()
  await expect(office.getByRole('article')).toContainText('مبلغ تأییدشده')
}

async function finalizeAndExport(pm: Page, excelRequests: string[]) {
  await pm.goto('statements')
  await button(line(pm), 'واقعی').click()
  await button(line(pm), 'تأیید نهایی').click()
  const modal = pm.getByRole('dialog')
  await expect(modal).toContainText('۵۶٬۶۰۰٬۰۰۰ ریال')
  await button(modal, 'تأیید نهایی و قفل صورت‌وضعیت').click()
  await expect(line(pm)).toContainText('تأیید نهایی و قفل‌شده')
  await pm.reload()
  await expect(line(pm)).toContainText('تأیید نهایی و قفل‌شده')
  await expect(button(line(pm), 'تأیید نهایی')).toHaveCount(0)
  await expect(pm.getByRole('article')).toContainText('قفل‌شده در صورت‌وضعیت نهایی')
  expect(excelRequests).toEqual([])
  const download = pm.waitForEvent('download')
  await button(pm, 'خروجی اکسل صورت‌وضعیت').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/)
  const book = new ExcelJS.Workbook()
  await book.xlsx.readFile(await file.path())
  expect(book.worksheets.map((s) => s.name)).toEqual([
    'خلاصه صورت‌وضعیت',
    'تطابق ردیف‌ها',
    'کسورات مغایرت مصالح',
  ])
  expect(book.worksheets.every((s) => s.views[0]?.rightToLeft)).toBe(true)
  expect(book.worksheets[1]!.getSheetValues()).toContainEqual(
    expect.arrayContaining(['AB-2A', '1405/1/26', 'تأیید نهایی و قفل‌شده', 56600000]),
  )
  expect(book.worksheets[2]!.getRow(2).values).toEqual(expect.arrayContaining([decision, 1000000]))
}

test('approved report updates live Gantt, deduction, final statement and dashboard', async ({ page }) => {
  const isApiE2e = process.env.VITE_DATA_SOURCE === 'api'
  const excelRequests: string[] = []
  const trackExcel = (target: Page) => {
    target.context().on('request', (request) => {
      if (request.url().includes(isApiE2e ? '/statements/export.xlsx' : '/assets/exceljs'))
        excelRequests.push(request.url())
    })
  }
  trackExcel(page)
  await login(page, 'supervisor')
  const dashboard = await operator(page, 'pm')
  const progress = dashboard.locator('section').filter({ hasText: 'پیشرفت فیزیکی کل' }).locator('strong')
  await expect(progress).toHaveText('۱٫۴٪')
  await submitAndRevise(page)
  const control = await operator(page, 'control')
  const bar = control.getByRole('button', { name: /واحد ۲A.*دیوارچینی/ })
  await expect(bar).toHaveAccessibleDescription('پیشرفت ۰٪')
  const review = await operator(page, 'control')
  await review.goto('reviews')
  await button(review, today).click()
  await button(review, 'تأیید نهایی و اعمال در برنامه').click()
  await expect(bar).toHaveAccessibleDescription('پیشرفت ۱۰۰٪')
  await expect(progress).toHaveText('۲٫۸٪')

  const pm = await operator(page, 'pm')
  trackExcel(pm)
  await resolveVariance(pm)
  const technical = await operator(page, 'technical')
  await recordAsBuilt(technical)
  await finalizeAndExport(pm, excelRequests)
  expect(excelRequests.length).toBeGreaterThan(0)
  await expect(dashboard.getByText('کسر مصالح', { exact: true }).locator('..')).toContainText(
    '۱٬۰۰۰٬۰۰۰ ریال',
  )
  await expect(dashboard.getByText('خالص پرداختی', { exact: true }).locator('..')).toContainText(
    '۱۱۵٬۴۰۰٬۰۰۰ ریال',
  )
  await dashboard.getByRole('link', { name: 'صورت‌وضعیت پیمانکاران', exact: true }).click()
  await expect(dashboard).toHaveURL('statements')
  await expect(line(dashboard)).toContainText('تأیید نهایی و قفل‌شده')
  await dashboard.goBack()
  await dashboard.getByRole('link', { name: 'برنامه زمان‌بندی در گانت' }).click()
  await expect(dashboard).toHaveURL('gantt')
})

test('lazy browser ExcelJS reads its own WBS workbook', async ({ page }) => {
  await login(page, 'control')
  await page.goto('wbs')
  await button(page, 'ورود / خروجی اکسل WBS').click()
  const download = page.waitForEvent('download')
  await button(page, 'دانلود فایل اکسل').click()
  const file = await download
  await page.getByLabel('انتخاب فایل اکسل برای ورود').setInputFiles({
    name: file.suggestedFilename(),
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await readFile(await file.path()),
  })
  await expect(button(page, 'تأیید و ورود فایل')).toBeEnabled()
})
