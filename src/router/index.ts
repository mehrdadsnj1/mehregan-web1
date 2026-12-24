import type { Component } from 'vue'
import { createRouter, type RouterHistory } from 'vue-router'
import type { Pinia } from 'pinia'
import type { QueryClient } from '@tanstack/vue-query'
import { isApi } from '../services/config'
import { domainQuery } from '../services'
import { useAuth } from '../stores/auth'
import { pages } from './pages'
import App from '../App.vue'

const views: Record<string, () => Promise<{ default: Component }>> = {
  dashboard: () => import('../views/DashboardView.vue'),
  settings: () => import('../views/SettingsView.vue'),
  gantt: () => import('../views/GanttView.vue'),
  project: () => import('../views/ProjectWizardView.vue'),
  wbs: () => import('../views/MasterWbsView.vue'),
  profile: () => import('../views/ProfileView.vue'),
  daily: () => import('../views/SiteSupervisorView.vue'),
  reviews: () => import('../views/ApprovalsVarianceView.vue'),
  warehouse: () => import('../views/WarehouseView.vue'),
  purchases: () => import('../views/ProcurementView.vue'),
  statements: () => import('../views/StatementsView.vue'),
}

export function createAppRouter(history: RouterHistory, pinia: Pinia, cache: QueryClient) {
  const router = createRouter({
    history,
    routes: [
      {
        path: '/login',
        name: 'login',
        meta: { title: 'ورود به سامانه', public: true },
        component: () => import('../views/LoginView.vue'),
      },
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
  let bootstrap: Promise<void> | undefined
  router.beforeEach(async (to) => {
    if (isApi) {
      bootstrap ??= useAuth(pinia).restoreSession()
      await bootstrap
    } else
      await Promise.all(
        (['projects', 'roles', 'members', 'users', 'disabledModules'] as const).map((key) =>
          cache.ensureQueryData(domainQuery(key)),
        ),
      )
    const auth = useAuth(pinia)
    auth.reconcileSession()
    if (!auth.authenticated) {
      if (to.name === 'login') return true
      return to.fullPath && to.fullPath !== '/'
        ? { name: 'login', query: { redirect: to.fullPath }, replace: true }
        : { name: 'login', replace: true }
    }
    if (auth.mustChangePassword) {
      if (to.name === 'login') return true
      return to.fullPath && to.fullPath !== '/'
        ? { name: 'login', query: { redirect: to.fullPath }, replace: true }
        : { name: 'login', replace: true }
    }
    if (to.name === 'login') {
      const target = auth.resolveSafeRedirect(to.query.redirect)
      return typeof target === 'string' ? { path: target, replace: true } : { ...target, replace: true }
    }
    const page = pages.find((p) => p.path === to.name)
    if (page && auth.can(page.permission)) return true
    return { name: auth.landing, replace: true }
  })
  return router
}
