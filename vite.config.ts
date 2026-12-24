import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'
import { base } from './basePath.ts'

export default defineConfig(({ command }) => ({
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
}))
