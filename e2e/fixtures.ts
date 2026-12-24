import { test as base, expect } from '@playwright/test'

export { expect }
export const test = base.extend<{ browserChecks: void }>({
  browserChecks: [
    async ({ context, baseURL }, use) => {
      const errors: string[] = []
      context.on('weberror', (event) => errors.push(String(event.error())))
      context.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) errors.push(message.text())
      })
      context.on('request', (request) => {
        const url = request.url()
        if (/^https?:/.test(url) && !url.startsWith(baseURL!)) errors.push('Outside app base: ' + url)
      })
      context.on('requestfailed', (request) => {
        if (request.failure()?.errorText !== 'net::ERR_ABORTED')
          errors.push(request.url() + ' ' + request.failure()?.errorText)
      })
      context.on('response', (response) => {
        if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
      })
      await use()
      expect(errors, 'Runtime, console and asset checks').toEqual([])
    },
    { auto: true },
  ],
})
