<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useProject } from '../../stores/project'
import ResourceAlerts from '../../components/wbs/ResourceAlerts.vue'
import { Search, CalendarDays, Menu, LogOut } from 'lucide-vue-next'
import { useAuth } from '../../stores/auth'
import { useUi } from '../../stores/ui'
import UserAvatar from '../../components/ui/UserAvatar.vue'
import { useProjectPresence } from '../../composables/useProjectPresence'
import { pages } from '../../router/pages'
import BaseModal from '../../components/ui/BaseModal.vue'
import BaseInput from '../../components/ui/BaseInput.vue'
import StatusBadge from '../../components/ui/StatusBadge.vue'
const ui = useUi(),
  auth = useAuth(),
  project = useProject(),
  router = useRouter()
const { online, self } = useProjectPresence()
async function signOut() {
  if (!project.canSwitch()) return
  ui.mobileOpen = false
  await auth.logout()
  await router.replace({ name: 'login' })
}
const colleagues = computed(() => online.value.filter((p) => p.user.id !== auth.userId))
const search = ref(false),
  term = ref('')
const results = computed(() =>
  pages.filter((p) => auth.can(p.permission) && p.title.includes(term.value.trim())),
)
const today = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(
  new Date(),
)
</script>
<template>
  <header
    class="sticky top-0 z-20 flex h-[68px] items-center justify-between gap-2 border-b bg-card px-3 lg:px-6"
  >
    <div class="flex min-w-0 items-center gap-3">
      <button class="lg:hidden" aria-label="منو" @click="ui.mobileOpen = true"><Menu :size="20" /></button>
      <h1 class="truncate text-base font-bold lg:text-lg">{{ $route.meta.title }}</h1>
      <StatusBadge class="max-xl:hidden"><CalendarDays :size="14" />{{ today }}</StatusBadge>
    </div>
    <div class="flex shrink-0 items-center gap-1.5 sm:gap-3 lg:gap-5">
      <button
        class="flex items-center gap-2 rounded-md border bg-canvas p-2 text-xs text-muted"
        aria-label="جستجو"
        @click="search = true"
      >
        <Search :size="16" /><span class="hidden pe-10 xl:block">جستجو در سامانه</span>
      </button>
      <div class="relative" @keydown.esc="($refs.people as HTMLDetailsElement).open = false">
        <details
          ref="people"
          @focusout="
            !($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node) &&
            (($refs.people as HTMLDetailsElement).open = false)
          "
        >
          <summary
            class="flex cursor-pointer list-none items-center gap-2 text-xs text-muted"
            aria-label="همکاران آنلاین"
          >
            <span class="hidden md:block">همکاران آنلاین</span>
            <span class="flex -space-x-2">
              <UserAvatar v-for="p in colleagues.slice(0, 3)" :key="p.user.id" :user="p.user" :size="26" />
              <span v-if="!colleagues.length">۰</span>
            </span>
          </summary>
          <div class="absolute end-0 top-10 w-56 rounded-lg border bg-white p-3 shadow-lg">
            <p v-for="p in colleagues" :key="p.user.id" class="flex items-center gap-2 py-2">
              <UserAvatar :user="p.user" :status="p.status" :size="26" />
              {{ p.user.fullName
              }}<small class="ms-auto text-muted">{{ p.status === 'busy' ? 'مشغول' : 'آنلاین' }}</small>
            </p>
            <RouterLink to="/profile" class="block border-t pt-2 text-primary">همه همکاران پروژه</RouterLink>
          </div>
        </details>
      </div>
      <ResourceAlerts />
      <div
        class="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-canvas p-1 shadow-[0_1px_2px_rgba(30,45,32,0.03)]"
      >
        <RouterLink
          to="/profile"
          :aria-label="`پروفایل کاربری — ${auth.user?.fullName ?? ''}`"
          class="inline-flex shrink-0 items-center gap-2 rounded-full px-2 py-0.5 transition-colors duration-120 hover:bg-surface"
        >
          <UserAvatar :user="auth.user" :status="self?.status ?? 'online'" :size="28" variant="solid" />
          <span class="hidden flex-col text-start leading-tight sm:flex">
            <span class="max-w-36 truncate text-xs font-semibold text-ink">{{ auth.user?.fullName }}</span>
            <span class="text-[11px] font-medium text-muted">{{ auth.label }}</span>
          </span>
        </RouterLink>

        <span aria-hidden="true" class="h-6 w-px bg-border" />

        <button
          type="button"
          aria-label="خروج از حساب"
          title="خروج از سامانه"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1 text-xs font-medium text-danger transition-colors duration-120 hover:bg-danger hover:text-white"
          @click="signOut"
        >
          <LogOut :size="18" />
          <span class="hidden sm:inline">خروج</span>
        </button>
      </div>
    </div>
  </header>
  <BaseModal v-model="search" title="جستجو در سامانه"
    ><BaseInput v-model="term" placeholder="نام بخش" autofocus /><RouterLink
      v-for="p in results"
      :key="p.path"
      class="block border-b py-3"
      :to="{ name: p.path }"
      @click="search = false"
      >{{ p.title }}</RouterLink
    >
    <p v-if="!results.length" class="p-4">موردی یافت نشد</p></BaseModal
  >
</template>
