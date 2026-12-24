<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { pages } from '../router/pages'
import { useAuth } from '../stores/auth'
import { useLiveActivity } from '../composables/useProjectPresence'
import { syncTabs } from '../services'
import AppSidebar from './components/AppSidebar.vue'
import AppHeader from './components/AppHeader.vue'
import { useUi } from '../stores/ui'
const ui = useUi()
useLiveActivity()
const auth = useAuth(),
  route = useRoute(),
  router = useRouter()
let stop: (() => void) | undefined
onMounted(() => {
  stop = syncTabs()
})
onUnmounted(() => stop?.())
watch(
  () =>
    auth.authenticated &&
    !auth.mustChangePassword &&
    auth.can(pages.find((p) => p.path === route.name)?.permission),
  (ok) => {
    if (!ok) void router.replace(auth.authenticated && !auth.mustChangePassword ? '/' : { name: 'login' })
  },
)
const DevRoleSwitcher = import.meta.env.VITE_DATA_SOURCE !== 'api' &&
  (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_SWITCHER === 'true')
  ? defineAsyncComponent(() => import('./components/DevRoleSwitcher.vue'))
  : null
</script>
<template>
  <div dir="rtl" class="flex min-h-dvh text-sm" @keydown.esc="ui.mobileOpen = false">
    <button
      v-if="ui.mobileOpen"
      class="fixed inset-0 z-30 bg-ink/30 lg:hidden"
      aria-label="بستن منو"
      @click="ui.mobileOpen = false"
    />
    <AppSidebar />
    <div class="min-w-0 flex-1">
      <AppHeader />
      <main class="p-4 lg:p-6"><slot /></main>
    </div>
    <component :is="DevRoleSwitcher" v-if="DevRoleSwitcher" />
    <div role="status" class="pointer-events-none fixed start-4 end-4 top-20 z-50 flex justify-center">
      <span v-if="ui.toast" class="max-w-lg rounded-lg bg-ink px-4 py-2 text-center text-white">{{
        ui.toast
      }}</span>
    </div>
  </div>
</template>
