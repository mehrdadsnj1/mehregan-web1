import { existsSync, readdirSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { chromium, defineConfig } from '@playwright/test'
import { base } from './basePath.ts'

const bundled = chromium.executablePath()
const cache = dirname(dirname(dirname(bundled)))
const cached = existsSync(cache) ? readdirSync(cache).filter((dir) => /^chromium-\d+$/.test(dir)) : []
const executablePath = [
  bundled,
  ...(process.env.PATH ?? '')
    .split(delimiter)
    .flatMap((dir) =>
      ['chromium', 'chromium-browser', 'google-chrome', 'chrome.exe'].map((name) => join(dir, name)),
    ),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...cached
    .sort()
    .reverse()
    .map((dir) => bundled.replace(/chromium-\d+/, dir)),
].find((path) => existsSync(path))

const isApiE2e = process.env.VITE_DATA_SOURCE === 'api'

function preview(port: number, demo: boolean) {
  const outDir = demo ? 'dist-demo' : 'dist'
  // Vite normally allows only one preview per project. Each mode has a distinct directory and port.
  return {
    command: `vite build --outDir ${outDir} && vite preview --outDir ${outDir} --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    env: demo
      ? {
          VITE_ENABLE_DEMO_SWITCHER: 'true',
          VITE_DATA_SOURCE: 'mock',
          VITE_API_BASE_URL: '',
          VITE_WS_URL: '',
        }
      : { VITE_ENABLE_DEMO_SWITCHER: 'false' },
    url: `http://127.0.0.1:${port}${base}`,
    timeout: 120_000,
  }
}
const production = preview(4173, false)
const demo = preview(4174, true)
if (!executablePath) production.command = 'playwright install chromium && ' + production.command

export default defineConfig({
  testDir: './e2e',
  webServer: [production, demo],
  workers: isApiE2e ? 1 : 3,
  timeout: 60_000,
  use: {
    baseURL: production.url,
    viewport: { width: 1440, height: 900 },
    launchOptions: executablePath ? { executablePath } : {},
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 7000,
  },
  projects: [
    { name: 'production', testIgnore: '**/demo.spec.ts' },
    { name: 'demo', testMatch: '**/demo.spec.ts', use: { baseURL: demo.url } },
  ],
})
