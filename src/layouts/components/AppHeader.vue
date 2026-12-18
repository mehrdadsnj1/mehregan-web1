<script setup lang="ts">
import { ref, computed } from 'vue'
import { Search, Bell, CalendarDays, Menu } from 'lucide-vue-next'
import { useAuth } from '../../stores/auth'
import { useUi } from '../../stores/ui'
import { useProject } from '../../stores/project'
import { roleLabels } from '../../types/rbac'
import { pages } from '../../router/pages'
import { useDomain } from '../../services'
import BaseModal from '../../components/ui/BaseModal.vue'
import BaseInput from '../../components/ui/BaseInput.vue'
import StatusBadge from '../../components/ui/StatusBadge.vue'
const ui = useUi(),
  auth = useAuth(),
  project = useProject()
const { data: users } = useDomain('users'),
  { data: presence } = useDomain('presence')
const colleagues = computed(
  () =>
    presence.value
      ?.filter((p) => p.projectId === project.active?.id && p.online && p.userId !== auth.user?.id)
      .map((p) => ({ ...p, name: users.value?.find((u) => u.id === p.userId)?.fullName })) ?? [],
)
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
    <div class="flex shrink-0 items-center gap-3 lg:gap-5">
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
            <span class="flex -space-x-2"
              ><span
                v-for="(p, i) in colleagues.slice(0, 3)"
                :key="p.userId"
                class="grid size-7 place-items-center rounded-full border-2 border-white font-bold"
                :class="['bg-surface', 'bg-[#DCE7DE]', 'bg-[#F3DFC0]'][i]"
                >{{ p.name?.[0] }}</span
              ></span
            >
          </summary>
          <div class="absolute end-0 top-10 w-48 rounded-lg border bg-white p-3 shadow-lg">
            <p v-for="p in colleagues" :key="p.userId" class="flex items-center gap-2 py-2">
              <i class="size-2 rounded-full" :class="p.status === 'busy' ? 'bg-warning' : 'bg-success'" />{{
                p.name
              }}<small class="ms-auto text-muted">{{ p.status === 'busy' ? 'مشغول' : 'آنلاین' }}</small>
            </p>
          </div>
        </details>
      </div>
      <button aria-label="اعلان‌ها" class="relative p-1" @click="ui.notify('به سامانه مهرگان خوش آمدید')">
        <Bell :size="19" /><span
          class="absolute -end-1 -top-1 grid size-4 place-items-center rounded-full bg-danger text-[10px] text-white"
          >۱</span
        >
      </button>
      <span class="hidden border-s ps-4 text-sm font-medium text-primary sm:block">{{
        roleLabels[auth.role]
      }}</span>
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
