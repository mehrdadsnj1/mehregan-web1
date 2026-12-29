import { expect, test } from './fixtures'
import { login } from './helpers/auth'

test('private signature and uploaded avatar render through authenticated Blob URLs', async ({ page, request }) => {
  test.skip(process.env.VITE_DATA_SOURCE !== 'api', 'Requires the authenticated media service')
  await login(page, 'pm')
  const signatureRequest = page.waitForRequest(/\/api\/v1\/media\/[\w-]+$/)
  await page.goto('profile')
  const signature = page.getByAltText('پیش‌نمایش امضا')
  await expect(signature).toHaveAttribute('src', /^blob:/)
  await expect.poll(() => signature.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  const download = await signatureRequest
  expect((await download.headerValue('authorization'))?.startsWith('Bearer ')).toBe(true)
  expect((await request.get(download.url())).status()).toBe(401)

  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    canvas.getContext('2d')!.fillRect(0, 0, 32, 32)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  const uploaded = page.waitForResponse((response) =>
    response.request().method() === 'POST' && response.url().endsWith('/api/v1/media'),
  )
  await page.getByLabel('تغییر تصویر پروفایل').setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  })
  const response = await uploaded
  expect(response.ok()).toBe(true)
  const avatar = page.locator('main img[src^="blob:"]').filter({ visible: true })
  await expect.poll(() => avatar.evaluateAll((images) =>
    images.some((img) => (img as HTMLImageElement).naturalWidth === 32),
  )).toBe(true)
  expect((await request.get((await response.json()).url)).status()).toBe(401)
})
