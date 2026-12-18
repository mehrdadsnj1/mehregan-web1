import { connectCache } from './services'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { RouterView, type RouterHistory } from 'vue-router'
import { createAppRouter } from './router'
export function createMehreganApp(history: RouterHistory) {
  const pinia = createPinia()
  const cache = new QueryClient({ defaultOptions: { queries: { staleTime: 60000 } } })
  const router = createAppRouter(history, pinia, cache)
  const app = createApp(RouterView)
  app.use(pinia)
  app.use(VueQueryPlugin, { queryClient: cache })
  app.use(router)
  app.onUnmount(connectCache(cache))
  return { app, router, pinia, cache }
}
