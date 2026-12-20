<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { ChevronsUpDown, RotateCcw, Users } from 'lucide-vue-next'
import type { RoleId } from '../../types/rbac'
import { useAuth } from '../../stores/auth'
import { useProject } from '../../stores/project'
import { useUi } from '../../stores/ui'
import { resetDemoData } from '../../services'
const auth = useAuth(),
  project = useProject(),
  ui = useUi(),
  router = useRouter(),
  cache = useQueryClient()
const expanded = ref(false)
async function switchRole(role: RoleId) {
  if (!project.canSwitch()) return
  auth.switchRole(role)
  await router.replace('/')
}
async function reset() {
  if (!project.canSwitch()) return
  await cache.cancelQueries()
  await resetDemoData()
  await cache.resetQueries({ queryKey: ['mehregan'] })
  project.selected = ''
  ui.collapsed = false
  if (!auth.reconcileSession()) {
    await auth.logout()
    await router.replace({ name: 'login' })
  } else {
    await switchRole('projectManager')
  }
  ui.notify('داده‌های دمو بازنشانی شد')
}
</script>
<template>
  <aside
    class="fixed bottom-4 end-4 z-20 max-w-[calc(100vw-2rem)] rounded-xl border bg-card p-2 text-xs shadow-lg"
  >
    <div class="flex items-center justify-between gap-4">
      <button
        class="flex items-center gap-2 p-1 font-bold text-primary"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <Users :size="15" />تغییر نقش<ChevronsUpDown :size="14" />
      </button>
      <button v-if="expanded" class="flex items-center gap-1 p-1 text-muted hover:text-danger" @click="reset">
        <RotateCcw :size="13" />ریست دیتای دمو
      </button>
    </div>
    <div v-if="expanded" class="mt-2 grid max-h-56 grid-cols-3 gap-1 overflow-y-auto sm:grid-cols-4">
      <button
        v-for="{ name: label, id: key } in auth.roles"
        :disabled="!auth.assignments.some((m) => m.roleIds.includes(key))"
        :key="key"
        class="rounded px-2 py-2"
        :class="key === auth.role ? 'bg-primary text-white' : 'bg-canvas hover:bg-surface'"
        :aria-pressed="key === auth.role"
        @click="switchRole(key)"
      >
        {{ label }}
      </button>
    </div>
  </aside>
</template>
