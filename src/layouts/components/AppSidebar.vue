<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { LogOut, PanelRight, Settings } from 'lucide-vue-next'
import { pages } from '../../router/pages'
import { useAuth } from '../../stores/auth'
import { useUi } from '../../stores/ui'
import { useProject } from '../../stores/project'
import UserAvatar from '../../components/ui/UserAvatar.vue'
import { useProjectPresence } from '../../composables/useProjectPresence'
import BaseSelect from '../../components/ui/BaseSelect.vue'
const ui = useUi(),
  auth = useAuth(),
  project = useProject(),
  router = useRouter()
const { self } = useProjectPresence()
const logoSrc = `${import.meta.env.BASE_URL}brand/mark.png`
const small = computed(() => ui.collapsed && !ui.mobileOpen)
const groups = computed(() => {
  const visible = pages.filter((p) => p.group && auth.can(p.permission))
  return Array.from(new Set(visible.map((p) => p.group)), (title) => ({
    title,
    links: visible.filter((p) => p.group === title),
  }))
})
const options = computed(
  () =>
    project.projects
      ?.filter((p) => auth.accessibleProjects.includes(p.id))
      .map((p) => ({ label: p.name, value: p.id })) ?? [],
)
const selectionKey = ref(0)
function choose(id?: string) {
  if (id && !project.select(id)) selectionKey.value++
}
function toggle() {
  if (ui.mobileOpen) ui.mobileOpen = false
  else ui.collapsed = !ui.collapsed
}
async function signOut() {
  if (!project.canSwitch()) return
  ui.mobileOpen = false
  await auth.logout()
  await router.replace({ name: 'login' })
}
</script>
<template>
  <aside
    class="fixed start-0 top-0 z-40 h-dvh shrink-0 flex-col overflow-y-auto border-e bg-[#F2ECE0] lg:sticky lg:flex"
    :class="[small ? 'w-[76px]' : 'w-[260px]', ui.mobileOpen ? 'flex' : 'hidden']"
  >
    <div class="flex h-[68px] shrink-0 items-center justify-between border-b px-4">
      <div v-if="!small" class="flex items-center gap-3">
        <img :src="logoSrc" width="36" height="36" alt="مهرگان" class="h-9 w-9 shrink-0 object-contain" />
        <div>
          <strong class="text-xl text-primary">مهرگان</strong>
          <p class="text-[11px] text-muted">سامانه مدیریت پروژه</p>
        </div>
      </div>
      <button class="rounded p-2 text-muted hover:bg-surface" aria-label="تغییر وضعیت منو" @click="toggle">
        <PanelRight :size="19" />
      </button>
    </div>
    <div v-if="!small" class="border-b p-4">
      <BaseSelect
        :key="selectionKey"
        label="پروژه فعال"
        :options="options"
        :model-value="project.active?.id ?? ''"
        @update:model-value="choose"
      />
    </div>
    <nav class="space-y-3 p-3" aria-label="منوی اصلی">
      <section v-for="group in groups" :key="group.title" class="grid gap-1">
        <p v-if="!small && group.title !== 'مدیریت'" class="px-3 py-1 text-xs text-muted">
          {{ group.title }}
        </p>
        <RouterLink
          v-for="p in group.links"
          :key="p.path"
          :to="{ name: p.path }"
          class="link"
          :title="p.title"
          @click="ui.mobileOpen = false"
          ><component :is="p.icon" :size="18" /><span v-if="!small">{{ p.title }}</span></RouterLink
        >
      </section>
    </nav>
    <footer class="mt-auto grid gap-2 border-t p-3">
      <RouterLink
        v-if="auth.can('settings.read')"
        class="link"
        to="/settings"
        title="تنظیمات سامانه"
        @click="ui.mobileOpen = false"
        ><Settings :size="18" /><span v-if="!small">تنظیمات سامانه</span></RouterLink
      >
      <RouterLink
        to="/profile"
        title="پروفایل کاربری"
        class="flex items-center justify-center gap-3 rounded-lg border bg-card py-3"
        @click="ui.mobileOpen = false"
      >
        <UserAvatar :user="auth.user" :status="self?.status" :size="34" />
        <div v-if="!small" class="w-36">
          <strong class="block truncate">{{ auth.user?.fullName }}</strong>
          <p class="text-xs text-muted">{{ auth.label }}</p>
        </div>
      </RouterLink>
      <button type="button" class="link text-danger hover:bg-danger/10" title="خروج از حساب" @click="signOut">
        <LogOut :size="18" /><span v-if="!small">خروج از حساب</span>
      </button>
    </footer>
  </aside>
</template>
<style scoped>
.link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  border-radius: 6px;
}
.link:hover {
  background: var(--color-surface);
}
.link.router-link-active {
  background: var(--color-primary);
  color: white;
}
</style>
