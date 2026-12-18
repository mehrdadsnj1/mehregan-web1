<script setup lang="ts">
import { computed } from 'vue'
import { PanelRight, Settings } from 'lucide-vue-next'
import { pages } from '../../router/pages'
import { useAuth } from '../../stores/auth'
import { useUi } from '../../stores/ui'
import { useProject } from '../../stores/project'
import { roleLabels } from '../../types/rbac'
import BaseSelect from '../../components/ui/BaseSelect.vue'
const ui = useUi(),
  auth = useAuth(),
  project = useProject()
const small = computed(() => ui.collapsed && !ui.mobileOpen)
const groups = computed(() => {
  const visible = pages.filter((p) => p.group && auth.can(p.permission))
  return Array.from(new Set(visible.map((p) => p.group)), (title) => ({
    title,
    links: visible.filter((p) => p.group === title),
  }))
})
const options = computed(() => project.projects?.map((p) => ({ label: p.name, value: p.id })) ?? [])
function toggle() {
  if (ui.mobileOpen) ui.mobileOpen = false
  else ui.collapsed = !ui.collapsed
}
</script>
<template>
  <aside
    class="fixed start-0 top-0 z-40 h-dvh shrink-0 flex-col overflow-y-auto border-e bg-[#F2ECE0] lg:sticky lg:flex"
    :class="[small ? 'w-[76px]' : 'w-[260px]', ui.mobileOpen ? 'flex' : 'hidden']"
  >
    <div class="flex h-[68px] shrink-0 items-center justify-between border-b px-4">
      <div v-if="!small" class="flex items-center gap-3">
        <img src="/brand/fallback.svg" width="36" alt="مهرگان" />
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
        label="پروژه فعال"
        :options="options"
        :model-value="project.active?.id ?? ''"
        @update:model-value="project.selected = $event ?? ''"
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
        <span class="relative grid size-8 place-items-center rounded-full bg-primary text-white"
          >{{ auth.user?.fullName[0]
          }}<i class="absolute end-0 bottom-0 size-2.5 rounded-full border border-white bg-green-600"
        /></span>
        <div v-if="!small" class="w-36">
          <strong>{{ auth.user?.fullName }}</strong>
          <p class="text-xs text-muted">{{ roleLabels[auth.role] }}</p>
        </div>
      </RouterLink>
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
