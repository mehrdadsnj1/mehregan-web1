<script setup lang="ts">
import { Blocks } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import { useAuth } from '../../stores/auth'
import { modules } from '../../services/permissions'
import { setModuleEnabled } from '../../services/adapters'
import { useAction } from '../../composables/useAction'
const auth = useAuth()
const { run, pending } = useAction()
function toggle(id: string, enabled: boolean) {
  return run(() => setModuleEnabled(auth.actor, id, enabled), 'وضعیت ماژول ذخیره شد.')
}
</script>
<template>
  <BaseCard class="min-w-0">
    <template #header
      ><span class="flex items-center gap-2"
        ><Blocks class="text-primary" :size="18" />ماژول‌ها و توسعه سامانه</span
      ></template
    >
    <template #actions><StatusBadge variant="gold">هسته مهرگان</StatusBadge></template>
    <p class="mb-3 text-xs leading-6 text-muted">
      ماژول‌های اختیاری را بدون حذف اطلاعاتشان فعال یا غیرفعال کنید.
    </p>
    <div v-for="m in modules" :key="m.id" class="flex items-center justify-between gap-2 border-t py-3">
      {{ m.name }}
      <BaseToggle
        :aria-label="m.name"
        :model-value="!auth.disabled?.includes(m.id)"
        :disabled="pending || m.id === 'settings'"
        @update:model-value="toggle(m.id, !!$event)"
      />
    </div>
  </BaseCard>
</template>
