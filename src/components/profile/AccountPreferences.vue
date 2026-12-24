<script setup lang="ts">
import { computed } from 'vue'
import { Bell, Monitor, Smartphone } from 'lucide-vue-next'
import { useQuery } from '@tanstack/vue-query'
import BaseToggle from '../ui/BaseToggle.vue'
import BaseCard from '../ui/BaseCard.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import { useAuth } from '../../stores/auth'
import { listSessions, updatePreferences } from '../../services/adapters'
import { defaults, preferenceLabels, type Preferences } from '../../types/profile'
import { useAction } from '../../composables/useAction'
const auth = useAuth(),
  { run, pending } = useAction()
const preferences = computed(() => auth.user?.preferences ?? defaults)
const { data: sessions } = useQuery({
  queryKey: ['mehregan', 'sessions', auth.userId],
  queryFn: listSessions,
})
function change(key: keyof Preferences, value: boolean) {
  run(() => updatePreferences(auth.actor, { ...preferences.value, [key]: value }), 'تنظیمات اعلان ذخیره شد.')
}
</script>
<template>
  <BaseCard>
    <template #header
      ><span class="flex items-center gap-2"
        ><Bell class="text-primary" :size="18" />اعلان‌ها و امنیت حساب</span
      ></template
    >
    <div class="grid gap-5 sm:grid-cols-2">
      <div class="grid gap-3">
        <strong>اعلان‌های هوشمند</strong>
        <div
          v-for="(label, key) in preferenceLabels"
          :key="key"
          class="flex items-center justify-between gap-2 text-xs"
        >
          {{ label
          }}<BaseToggle
            :disabled="pending"
            :aria-label="label"
            :model-value="preferences[key]"
            @update:model-value="change(key, !!$event)"
          />
        </div>
      </div>
      <div class="space-y-4 sm:border-s sm:ps-5">
        <strong>نشست‌های فعال</strong>
        <div v-for="s in sessions" :key="s.id" class="flex flex-wrap items-center gap-2 text-xs">
          <component :is="s.current ? Monitor : Smartphone" class="text-muted" :size="16" />{{ s.name
          }}<StatusBadge v-if="s.current" variant="success">نشست فعلی</StatusBadge>
        </div>
      </div>
    </div>
  </BaseCard>
</template>
