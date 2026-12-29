import ExcelJS from 'exceljs'
import type { Locator, Page, Response } from '@playwright/test'
import type { CatalogTreeNode, CatalogPreview, CatalogWorkspace } from '../src/types/catalog'
import { test, expect } from './fixtures'
import { login } from './helpers/auth'
import { button, checkLayout } from './helpers/assertions'

test.skip(process.env.VITE_DATA_SOURCE !== 'api', 'Requires Fastify and the seeded PostgreSQL test database')

const deck = '04.05.03.06'
const riser = '04.07.02.05'
const vent = '04.07.02.06'
const tile = '04.09.07.02'
const milestone = '05.05.08'
const note = 'نقشه اجرایی و آخرین بازنگری بررسی شد.'

function response(page: Page, path: string, method = 'POST') {
  return page.waitForResponse((r) => r.url().endsWith(path) && r.request().method() === method)
}

async function command(result: Response, revision?: number) {
  expect(result.ok(), await result.text()).toBe(true)
  const headers = result.request().headers()
  expect(headers['idempotency-key']).toBeTruthy()
  expect(headers['if-match']).toBe(revision === undefined ? undefined : '"' + revision + '"')
  return result.json()
}

async function choose(select: Locator, name: string) {
  const option = select.locator('option').filter({ hasText: name }).first()
  await select.selectOption((await option.getAttribute('value')) ?? '')
}

async function inspectCatalog(page: Page) {
  const tree = response(page, '/catalog/releases/v1.0/tree', 'GET')
  await page.goto('wbs')
  function flatten(nodes: CatalogTreeNode[]): CatalogTreeNode[] {
    return nodes.flatMap((n) => [n, ...flatten(n.children)])
  }
  const nodes = flatten(await (await tree).json())
  expect(nodes).toHaveLength(833)
  expect(nodes.filter((n) => n.schedulable)).toHaveLength(723)
  expect(new Set(nodes.map((n) => n.depth))).toEqual(new Set([1, 2, 3, 4]))
  await expect(page.getByTestId('catalog-count')).toContainText('۸۳۳')
  await page.getByTestId('catalog-search').fill(deck)
  await page.getByTestId('catalog-node-' + deck).click()
  await expect(page.getByTestId('catalog-rate')).toHaveAttribute('data-value', '100')
  const candidates = page.getByTestId('catalog-candidates').locator('tbody tr')
  await expect(candidates).toHaveCount(3)
  for (const gauge of [/۲۲|22/, /۱۸|18/, /۱۴|14/])
    await expect(candidates.filter({ hasText: gauge }).first()).toBeVisible()
  await expect(page.getByTestId('catalog-gates').locator('li')).toHaveCount(4)
  await checkLayout(page)
}

async function editedTemplate(page: Page) {
  const download = page.waitForEvent('download')
  await page.getByTestId('excel-download').click()
  const book = new ExcelJS.Workbook()
  await book.xlsx.readFile(await (await download).path())
  expect(book.worksheets.map((s) => s.name)).toEqual([
    'کل پروژه',
    'طبقات',
    'تیپ A',
    'مکان‌های پیشرفته',
    '_meta',
  ])
  expect(book.getWorksheet('_meta')?.state).toBe('hidden')
  expect(book.getWorksheet('_meta')?.getCell('B2').text).toBe('v1.0')
  let edited = false
  book.getWorksheet('طبقات')!.eachRow((row) => {
    if (row.getCell(1).text !== deck) return
    expect(row.getCell(5).text).toBe('99.10')
    expect(row.getCell(6).text).toBe('199')
    row.getCell(6).value = '199.000001'
    edited = true
  })
  expect(edited).toBe(true)
  return {
    name: 'boq.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await book.xlsx.writeBuffer()),
  }
}

async function openGate(page: Page) {
  await page.getByLabel('جستجوی فعالیت', { exact: true }).fill(deck)
  await page.locator('[data-task][data-catalog-code="' + deck + '"] button').first().click()
  const gate = page.locator('[data-gate-code="G02"]')
  await expect(gate).toBeVisible()
  return gate
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test('Catalog v2 round trip at ' + viewport.width, async ({ page, context }) => {
    test.setTimeout(120_000)
    await page.setViewportSize(viewport)
    await login(page, 'control')
    expect((await context.cookies()).find((c) => c.name === 'mehregan_refresh')).toMatchObject({
      httpOnly: true,
      path: '/api/v1/auth',
    })
    await inspectCatalog(page)
    await page.goto('project')
    const byId = (id: string) => page.getByTestId(id)
    const next = byId('catalog-next')

    // Step 1: Project metadata + Floors & Unit Types + Option 3 Advanced LBS (Riser + SERVES link)
    await button(page, 'تعریف پروژه جدید').click()
    await page.getByLabel('نام پروژه', { exact: true }).fill('پروژه آزمون عرشه')
    await page.getByLabel('کد پروژه', { exact: true }).fill('CAT-' + viewport.width)
    await page.getByLabel('تاریخ شروع (شمسی)').fill('۱۴۰۵/۱/۲۶')
    await page.getByLabel('نام فضای ۱').fill('حمام شمالی')

    // Expand optional Advanced LBS panel to add a riser and SERVES spatial relation to the bathroom
    await byId('advanced-lbs-toggle').click()
    await byId('lbs-kind').selectOption('riser')
    await byId('lbs-name').fill('رایزر غربی')
    await byId('lbs-add').click()
    await choose(byId('link-from'), 'رایزر غربی')
    await choose(byId('link-to'), 'حمام شمالی')
    await byId('link-type').selectOption('SERVES')
    await byId('link-add').click()
    await checkLayout(page)

    const created = response(page, '/projects/catalog-project')
    const initialSave = response(page, '/catalog-setup', 'PUT')
    const setup = response(page, '/catalog-setup', 'GET')
    await next.click()
    const result = await created
    expect(result.status()).toBe(201)
    const project = await command(result)
    expect(project).toMatchObject({
      setupMode: 'catalog_v2',
      catalogReleaseVersion: 'v1.0',
      startDate: '2026-04-15',
      setupRevision: 1,
    })
    await command(await initialSave, 1)
    const loaded: CatalogWorkspace = await (await setup).json()
    expect(loaded.projectId).toBe(project.id)
    expect(loaded.archetypes).toHaveLength(1)

    // Step 2: Master WBS activity selection & V17 candidate rate lock
    async function selectActivity(code: string) {
      await byId('catalog-search').fill(code)
      await byId('catalog-check-' + code).check()
    }
    for (const code of ['02.01', deck, riser, tile, milestone]) await selectActivity(code)
    await byId('rate-' + deck).click()
    await byId('candidate-V15.18-18').click()
    await checkLayout(page)

    const savedStep2 = response(page, '/catalog-setup', 'PUT')
    await next.click()
    const locked: CatalogWorkspace = await command(await savedStep2, 2)
    expect(locked.selections.find((s) => s.wbsCode === deck)).toMatchObject({
      rateSource: 'candidate',
      dailyRate: '99.10',
    })

    // Step 3: Option 3 Smart BOQ tabs (تیپ A, طبقات, کل پروژه, مکان‌های پیشرفته) + Excel
    const spaceId = loaded.archetypes[0]!.spaces[0]!.id
    const floorId = loaded.lbsNodes.find((n) => n.nodeKind === 'floor')!.id

    // Unit Type tab (تیپ A) is active by default — tile 40 in حمام شمالی
    await byId(`toggle-space-${spaceId}-${tile}`).check()
    await byId(`space-input-${spaceId}-${tile}`).fill('40')

    // Floors tab (طبقات) — deck 199 on طبقه ۱
    await button(page, /^طبقات \(/).click()
    await byId(`toggle-floor-${floorId}-${deck}`).check()
    await byId(`floor-input-${floorId}-${deck}`).fill('199')

    // Site tab (کل پروژه) — manual 02.01 = 4 days (milestone 05.05.08 already placed automatically on site)
    await button(page, /^کل پروژه \(/).click()
    await byId('toggle-site-02.01').check()
    await byId('site-input-02.01').fill('4')

    // Advanced locations tab (مکان‌های پیشرفته) — riser 22 on رایزر غربی
    await button(page, /^مکان‌های پیشرفته \(/).click()
    await byId('adv-add-code').selectOption(riser)
    await choose(byId('adv-add-place'), 'رایزر غربی')
    await byId('adv-add-btn').click()
    await byId('adv-input-' + riser).fill('22')
    await checkLayout(page)

    // Excel round-trip: download -> edit deck 199 -> 199.000001 -> upload diff -> apply
    await byId('excel-open').click()
    const file = await editedTemplate(page)
    const diff = response(page, '/catalog-setup/boq/preview?dryRun=true')
    await byId('excel-file').setInputFiles(file)
    expect(await (await diff).json()).toMatchObject({
      changes: [{ wbsCode: deck, previous: '199', quantity: '199.000001', delta: '0.000001' }],
    })
    await expect(page.locator('dialog[open]')).toContainText(/۰[.٫]۰۰۰۰۰۱|0\.000001/)
    await byId('excel-apply').click()

    // Go back to Step 2, add vent, return to Step 3, measure vent in حمام شمالی, test 409 STALE_BOQ_TEMPLATE
    await byId('catalog-step-2').click()
    await selectActivity(vent)
    await byId('catalog-step-3').click()
    await button(page, /^تیپ A \(/).click()
    await byId(`toggle-space-${spaceId}-${vent}`).check()
    await byId(`space-input-${spaceId}-${vent}`).fill('30')

    await byId('excel-open').click()
    const stale = response(page, '/catalog-setup/boq/preview?dryRun=true')
    await byId('excel-file').setInputFiles(file)
    expect((await stale).status()).toBe(409)
    expect(await (await stale).json()).toMatchObject({ code: 'STALE_BOQ_TEMPLATE' })
    await expect(page.locator('dialog[open]')).toContainText(/قدیمی|دوباره|تغییر/)
    await button(page.locator('dialog[open]'), 'بستن').first().click()

    // Step 4: Execution pattern & specialty crew capacity
    await next.click()
    await expect(byId('floorMode-0-parallel')).toBeVisible()
    await byId('floorMode-0-serial').click()
    await byId('floorMode-0-parallel').click()
    await checkLayout(page)

    // Step 5: Dry-run preview & publish
    const dryRun = response(page, '/catalog-setup/preview?dryRun=true')
    await next.click()
    const preview: CatalogPreview = await (await dryRun).json()
    expect(preview.tasks).toHaveLength(6)
    expect(preview.summary.milestones).toBe(1)
    expect(preview.summary.gateCount).toBeGreaterThan(0)
    expect(preview.unresolvedRelations.length).toBeGreaterThan(0)
    expect(preview.tasks.find((t) => t.catalogWbsCode === deck)).toMatchObject({
      dailyRate: '99.10',
      durationDays: 3,
      volume: { value: '199.000001' },
    })
    expect(preview.tasks.find((t) => t.catalogWbsCode === '02.01')).toMatchObject({
      durationDays: 4,
      dailyRate: null,
    })
    expect(preview.tasks.find((t) => t.catalogWbsCode === milestone)).toMatchObject({
      durationDays: 0,
      isMilestone: true,
    })
    expect(preview.dependencies).toContainEqual(
      expect.objectContaining({
        predecessorTaskId: preview.tasks.find((t) => t.catalogWbsCode === riser)!.id,
        successorTaskId: preview.tasks.find((t) => t.catalogWbsCode === vent)!.id,
      }),
    )
    await expect(page.getByText(/روابط حل‌نشده/).first()).toBeVisible()
    await checkLayout(page)

    const published = response(page, '/catalog-setup/publish')
    await byId('catalog-publish').click()
    const live: CatalogPreview = await command(await published, preview.setupRevision)
    expect(live.summary).toEqual(preview.summary)
    await expect(page).toHaveURL('gantt')
    await expect(page.locator('[data-task][data-catalog-code]')).toHaveCount(6)
    await expect(page.locator('[data-milestone]')).toBeVisible()
    await expect(page.locator('[data-task][data-catalog-code="' + milestone + '"]')).toContainText('۰ روز')
    await checkLayout(page)

    // Gantt G02 gate update & reload persistence
    const gate = await openGate(page)
    await gate.locator('select').selectOption('approved')
    await gate.locator('textarea').fill(note)
    const updated = response(page, '/gates/G02', 'PATCH')
    await button(gate, 'ثبت کنترل').click()
    const checked = await command(await updated, live.setupRevision)
    expect(checked).toMatchObject({
      status: 'approved',
      note,
      checkedAt: expect.any(String),
      checkedBy: expect.any(String),
    })
    await expect(gate.locator('[data-gate-actor]')).toBeVisible()
    await page.reload()
    const restored = await openGate(page)
    await expect(restored.locator('select')).toHaveValue('approved')
    await expect(restored.locator('textarea')).toHaveValue(note)
    await expect(restored.locator('[data-gate-actor]')).toBeVisible()
    await checkLayout(page)
  })
}
