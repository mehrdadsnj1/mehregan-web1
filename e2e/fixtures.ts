import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import { test as base, expect, type BrowserContext } from '@playwright/test'

const isApiE2e = process.env.VITE_DATA_SOURCE === 'api'
const backendDir = resolve(process.cwd(), '../mehrgan-back')

function isExpectedAuth401(url: string, status: number) {
  if (!isApiE2e || status !== 401) return false
  return /\/api\/v1\/auth\/(refresh|login)$/.test(new URL(url).pathname)
}

export function attachBrowserChecks(
  context: BrowserContext,
  baseURL: string,
  errors: string[],
  staleChecks?: Promise<void>[],
) {
  let staleSeen = false
  let staleConsole = false
  let pendingAuth401 = 0
  context.on('weberror', (event) => errors.push(String(event.error())))
  context.on('console', (message) => {
    if (!['error', 'warning'].includes(message.type())) return
    const text = message.text()
    if (
      isApiE2e &&
      pendingAuth401 > 0 &&
      text.includes('status of 401') &&
      text.includes('Failed to load resource')
    ) {
      pendingAuth401--
      return
    }
    if (
      staleConsole &&
      text.includes('Failed to load resource') &&
      text.includes('status of 409') &&
      new URL(message.location().url || baseURL, baseURL).pathname.endsWith('/boq/preview')
    ) {
      staleConsole = false
      return
    }
    errors.push(text)
  })
  context.on('request', (request) => {
    const url = request.url()
    if (/^https?:/.test(url) && !url.startsWith(baseURL)) errors.push('Outside app base: ' + url)
  })
  context.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED')
      errors.push(request.url() + ' ' + request.failure()?.errorText)
  })
  context.on('response', (response) => {
    if (response.status() >= 400) {
      if (isExpectedAuth401(response.url(), response.status())) {
        pendingAuth401++
        return
      }
      const url = new URL(response.url())
      if (
        isApiE2e &&
        staleChecks &&
        !staleSeen &&
        response.status() === 409 &&
        response.request().method() === 'POST' &&
        /^\/api\/v1\/projects\/[^/]+\/(?:catalog-setup\/)?boq\/preview$/.test(url.pathname) &&
        url.search === '?dryRun=true'
      ) {
        staleSeen = true
        staleConsole = true
        staleChecks.push(
          response
            .json()
            .then((body) => {
              if (body.code !== 'STALE_BOQ_TEMPLATE') errors.push('Unexpected BOQ conflict ' + body.code)
            })
            .catch(() => {
              errors.push('Invalid BOQ conflict response')
            }),
        )
        return
      }
      errors.push(response.status() + ' ' + response.url())
    }
  })
}

const contextMeta = new WeakMap<
  BrowserContext,
  { baseURL: string; errors: string[]; children: BrowserContext[] }
>()

export function registerChildContext(parent: BrowserContext, child: BrowserContext) {
  const meta = contextMeta.get(parent)
  if (!meta) return
  meta.children.push(child)
  attachBrowserChecks(child, meta.baseURL, meta.errors)
}

export { expect }
export const test = base.extend<{ browserChecks: void }>({
  browserChecks: [
    async ({ context, baseURL }, use, testInfo) => {
      if (isApiE2e && testInfo.project.name === 'production') {
        execSync('npm run db:reset:e2e', { cwd: backendDir, stdio: 'pipe' })
      }
      const errors: string[] = []
      const children: BrowserContext[] = []
      contextMeta.set(context, { baseURL: baseURL!, errors, children })
      const staleChecks: Promise<void>[] = []
      const boq = testInfo.title.startsWith('BOQ matrix, Excel and scoped overrides at ') ||
        testInfo.title.startsWith('Catalog v2 round trip at ')
      attachBrowserChecks(context, baseURL!, errors, boq ? staleChecks : undefined)
      await use()
      await Promise.all(staleChecks)
      if (boq && isApiE2e) expect(staleChecks).toHaveLength(1)
      for (const child of children) {
        await child.close().catch(() => {})
      }
      expect(errors, 'Runtime, console and asset checks').toEqual([])
    },
    { auto: true },
  ],
})
