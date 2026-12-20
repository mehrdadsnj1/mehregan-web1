import type { Component } from 'vue'
import { createRouter, type RouterHistory } from 'vue-router'
import type { Pinia } from 'pinia'
import type { QueryClient } from '@tanstack/vue-query'
import { domainQuery } from '../services'
import { useAuth } from '../stores/auth'
import { pages } from './pages'
import App from '../App.vue'

const views: Record<string, () => Promise<{ default: Component }>> = {
  settings: () => import('../views/SettingsView.vue'),
  gantt: () => import('../views/GanttView.vue'),
  project: () => import('../views/ProjectWizardView.vue'),
  wbs: () => import('../views/MasterWbsView.vue'),
  profile: () => import('../views/ProfileView.vue'),
  daily: () => import('../views/SiteSupervisorView.vue'),
  warehouse: () => import('../views/WarehouseView.vue'),
  purchases: () => import('../views/ProcurementView.vue'),
}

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
          component: views[path] ?? (() => import('../layouts/Placeholder.vue')),
        })),
      },
      { path: '/:pathMatch(.*)*', redirect: '/' },
    ],
  })
  router.beforeEach(async (to) => {
    await Promise.all(
      (['projects', 'roles', 'members', 'users', 'disabledModules'] as const).map((key) =>
        cache.ensureQueryData(domainQuery(key)),
      ),
    )
    const auth = useAuth(pinia)
    const page = pages.find((p) => p.path === to.name)
    if (page && auth.can(page.permission)) return true
    return { name: auth.landing, replace: true }
  })
  return router
}
