import { createRouter, type RouterHistory } from 'vue-router'
import type { Pinia } from 'pinia'
import type { QueryClient } from '@tanstack/vue-query'
import { domainQuery } from '../services'
import { useAuth } from '../stores/auth'
import { home, pages } from './pages'
import App from '../App.vue'
export function createAppRouter(history: RouterHistory, pinia: Pinia, cache: QueryClient) {
  const router = createRouter({
    history,
    routes: [
      {
        path: '/',
        component: App,
        children: pages.map(({ path, title }) => ({
          path,
          name: path,
          meta: { title },
          component: () => import('../layouts/Placeholder.vue'),
        })),
      },
      { path: '/:pathMatch(.*)*', redirect: '/' },
    ],
  })
  router.beforeEach(async (to) => {
    await Promise.all(
      (['projects', 'roles', 'members', 'users'] as const).map((key) =>
        cache.ensureQueryData(domainQuery(key)),
      ),
    )
    const auth = useAuth(pinia)
    const page = pages.find((p) => p.path === to.name)
    if (page && auth.can(page.permission)) return true
    const target = pages.find((p) => p.path === home[auth.role])!
    return { name: auth.can(target.permission) ? target.path : 'profile', replace: true }
  })
  return router
}
