import { useQueryClient } from '@tanstack/vue-query'
import { getActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory } from 'vue-router'
import { createMehreganApp } from '../src/app'

describe('application bootstrap', () => {
  it('renders the Persian root route', async () => {
    const { app, router } = createMehreganApp(createMemoryHistory())
    await router.push('/')
    await router.isReady()
    expect(await renderToString(app)).toContain('مهرگان')
  })

  it('provides Pinia and a Vue Query cache per app', () => {
    const first = createMehreganApp(createMemoryHistory()).app
    const second = createMehreganApp(createMemoryHistory()).app
    const pinia = first.runWithContext(() => getActivePinia())
    expect(pinia).toBeDefined()
    expect(pinia).not.toBe(second.runWithContext(() => getActivePinia()))
    const client = first.runWithContext(() => useQueryClient())
    client.setQueryData(['test'], 1)
    expect(second.runWithContext(() => useQueryClient().getQueryData(['test']))).toBeUndefined()
  })
})
