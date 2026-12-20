<script setup lang="ts">
import { ref } from 'vue'
import { ChevronDown, Sparkles } from 'lucide-vue-next'
import { roleLabels, type RoleKey } from '../../types/rbac'
import { DEMO_PASSWORD, DEMO_USERNAMES } from '../../services/seedAccess'

const emit = defineEmits<{
  fill: [payload: { username: string; password: string }]
  quickLogin: [payload: { username: string; password: string }]
}>()

const expanded = ref(false)
const accounts = (Object.keys(roleLabels) as RoleKey[]).map((key) => ({
  key,
  label: roleLabels[key],
  username: DEMO_USERNAMES[key],
}))
</script>

<template>
  <div class="border-t border-border pt-4">
    <button
      type="button"
      class="flex w-full items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-xs font-medium text-muted hover:bg-surface hover:text-ink"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="flex items-center gap-1.5">
        <Sparkles :size="14" class="text-accent" />
        ورود سریع دمو (محیط توسعه)
      </span>
      <ChevronDown :size="15" class="transition-transform" :class="{ 'rotate-180': expanded }" />
    </button>

    <div v-if="expanded" class="mt-2.5 flex flex-col gap-2">
      <p class="text-[11px] text-muted">
        رمز پیش‌فرض دمو:
        <code dir="ltr" class="rounded bg-surface px-1.5 py-0.5 font-mono text-ink">{{ DEMO_PASSWORD }}</code>
      </p>
      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="item in accounts"
          :key="item.key"
          type="button"
          class="flex flex-col items-start rounded-md border border-border bg-canvas px-2.5 py-1.5 text-start text-xs hover:border-primary hover:bg-surface"
          @click="emit('quickLogin', { username: item.username, password: DEMO_PASSWORD })"
          @contextmenu.prevent="emit('fill', { username: item.username, password: DEMO_PASSWORD })"
        >
          <span class="font-medium text-ink">{{ item.label }}</span>
          <span dir="ltr" class="font-mono text-[11px] text-muted">{{ item.username }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
