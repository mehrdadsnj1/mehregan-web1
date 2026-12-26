import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import { parseConfig } from './src/services/environment.ts'
import { base } from './basePath.ts'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  parseConfig(env)
  const proxyTarget = env.VITE_API_PROXY_TARGET
  const apiProxy = {
    '/api': { target: proxyTarget || 'http://127.0.0.1:3000', ws: true },
    '/health': proxyTarget || 'http://127.0.0.1:3000',
  }
  return {
    preview: { proxy: apiProxy },
    resolve: {
      alias:
        command === 'build'
          ? [
              { find: /^exceljs$/, replacement: 'exceljs/lib/exceljs.bare.js' },
              { find: /^events$/, replacement: 'events/' },
              { find: /^buffer$/, replacement: 'buffer/' },
            ]
          : [],
    },
    base,
    server: {
      proxy: apiProxy,
    },
    plugins: [
      vue(),
      tailwindcss(),
      {
        name: 'exceljs-xlsx-only',
        apply: 'build',
        enforce: 'pre',
        resolveId(source, importer) {
          // Only in-memory XLSX is used. Skip the Node file, sheet protection and CSV adapters.
          if (importer?.includes('/exceljs/lib/') && ['fs', 'crypto', '../csv/csv'].includes(source))
            return '\0exceljs-unused'
        },
        load(id) {
          if (id === '\0exceljs-unused') return 'export default {}'
        },
      },
    ],
    build: {
      rolldownOptions: {
        treeshake: {
          moduleSideEffects: (id) => (id.endsWith('/services/backupSchema.ts') ? false : undefined),
        },
        transform: { inject: { Buffer: ['buffer/', 'Buffer'], process: 'process/browser' } },
        output: {
          codeSplitting: {
            groups: [
              { name: 'vue', test: /node_modules\/(?:@vue|vue|vue-router|pinia|@tanstack)\// },
              { name: 'exceljs', test: /node_modules\/exceljs\//, includeDependenciesRecursively: false },
            ],
          },
        },
      },
    },
    test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
  }
})
