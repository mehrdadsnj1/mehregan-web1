import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { createRouter, RouterView, type RouterHistory } from 'vue-router'
import App from './App.vue'

export function createMehreganApp(history: RouterHistory) {
  const router = createRouter({
    history,
    routes: [{ path: '/', name: 'home', component: App }],
  })
  const app = createApp(RouterView)
  app.use(createPinia())
  app.use(router)
  app.use(VueQueryPlugin)
  return { app, router }
}
