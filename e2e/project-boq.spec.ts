import ExcelJS from 'exceljs'
import { test, expect } from './fixtures'
import { login } from './helpers/auth'
import { button, checkLayout } from './helpers/assertions'
import { snapshot } from './helpers/demo'

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test('BOQ matrix, Excel and scoped overrides at ' + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport)
    await login(page, 'pm')
    await page.goto('project')
    const before = await snapshot(page)
    const next = button(page, 'مرحله بعد')
    await button(page, 'حذف فضای پذیرایی').click()
    await expect(page.getByRole('alert')).toContainText('سوابق')
    await next.click()
    const protectedCell = page.getByRole('checkbox', { name: 'انتخاب دیوارچینی در پذیرایی' })
    await protectedCell.click()
    await expect(protectedCell).toBeChecked()
    await expect(page.getByRole('alert')).toContainText('سوابق')
    await button(page, 'پروژه با الگوی قدیمی').click()
    await page.getByLabel('نام پروژه', { exact: true }).fill('ساختمان نمونه')
    await page.getByLabel('کد پروژه').fill('P61')
    await page.getByLabel('تعداد تیپ A در گروه ۱').fill('۲')
    await button(page, 'افزودن طبقه همسان').click()
    await page.getByLabel('نوع فضا').selectOption('سایر')
    await button(page, 'افزودن فضا').click()
    await page.getByPlaceholder('نام فضا', { exact: true }).last().fill('آشپزخانه')
    await button(page, 'کپی از تیپ دیگر').click()
    await button(page, 'ایجاد کپی').click()
    await expect(page.getByLabel('نام تیپ')).toHaveValue('تیپ A (کپی)')
    await checkLayout(page)
    await next.click()
    await button(page, 'کپی فعالیت‌ها از فضای مشابه').click()
    await page.getByLabel('فضای مقصد').selectOption({ label: 'آشپزخانه' })
    await page.getByLabel('فضای مبدأ').selectOption({ label: 'تیپ A · پذیرایی' })
    await button(page, 'اعمال انتخاب‌ها').click()
    const selected = page.getByRole('checkbox', { name: 'انتخاب دیوارچینی در آشپزخانه' })
    await expect(selected).toBeChecked()
    const download = async () => {
      const file = page.waitForEvent('download')
      await button(page, 'دانلود فایل خام اکسل متره').click()
      const book = new ExcelJS.Workbook()
      await book.xlsx.readFile(await (await file).path())
      expect(book.getWorksheet('_meta')?.state).toBe('hidden')
      const sheet = book.worksheets[0]!
      expect(sheet.getCell('F1').value).toBe('آشپزخانه')
      expect(sheet.getCell('B2').value).toBe('دیوارچینی')
      sheet.getCell('F2').value = '۱۲٫۵'
      return {
        name: 'BOQ.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from(await book.xlsx.writeBuffer()),
      }
    }
    const input = page.getByLabel('بارگذاری فایل اکسل متره')
    const stale = await download()
    await page.getByRole('checkbox', { name: 'انتخاب اندود گچ در آشپزخانه' }).uncheck()
    await expect(page.getByText(/الگوی قبلی معتبر نیست/)).toBeVisible()
    await input.setInputFiles(stale)
    const modal = page.getByRole('dialog')
    await expect(modal.getByRole('alert')).toContainText('قدیمی')
    await button(modal, 'انصراف').click()
    const file = await download()
    await expect(page.getByText(/الگوی قبلی معتبر نیست/)).toHaveCount(0)
    await checkLayout(page)
    await input.setInputFiles(file)
    const fields = modal.getByLabel(/^مقدار اجرا /)
    await expect(fields).toHaveCount(4)
    await fields.first().fill('۲۰')
    await button(modal, 'انصراف').click()
    await expect(button(page, 'پیش‌نمایش واحدها')).toBeDisabled()
    await input.setInputFiles(file)
    await expect(fields.first()).toHaveValue('۱۲.۵')
    await fields.first().fill('۲۰')
    page.once('dialog', (d) => d.accept())
    await button(modal, 'هم‌تیپ‌های طبقه').first().click()
    await expect(fields.nth(1)).toHaveValue('۲۰')
    await expect(fields.nth(2)).toHaveValue('۱۲.۵')
    await button(modal, 'بازنشانی').last().click()
    await expect(fields.nth(1)).toHaveValue('۱۲.۵')
    await checkLayout(page)
    expect(await modal.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1)
    await button(modal, 'اعمال مقادیر متره').click()
    await expect(page.getByText('۵۷.۵', { exact: true })).toBeVisible()
    await next.click()
    await button(page, 'پیش‌نمایش برنامه').click()
    await button(page, 'ثبت پروژه و زمان‌بندی').click()
    await expect(page.getByText('پروژه ثبت و فعال شد.')).toBeVisible()
    await page.reload()
    await next.click()
    await button(page, 'پیش‌نمایش واحدها').click()
    await expect(fields.first()).toHaveValue('۲۰')
    await expect(fields.nth(3)).toHaveValue('۱۲.۵')
    const db = await snapshot(page)
    const created = db.projects.find((p) => p.code === 'P61')!
    expect(created.boq).toHaveLength(1)
    expect(created.boqOverrides).toHaveLength(1)
    expect(db.tasks.filter((t) => t.projectId === created.id).map((t) => t.volume.value)).toEqual([
      20, 12.5, 12.5, 12.5,
    ])
    expect(db.tasks.filter((t) => t.projectId !== created.id).map((t) => t.id)).toEqual(
      before.tasks.map((t) => t.id),
    )
  })
}
