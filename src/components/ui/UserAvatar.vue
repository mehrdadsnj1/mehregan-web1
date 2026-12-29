<script setup lang="ts">
import MediaImage from './MediaImage.vue'
import { computed } from 'vue'
import type { User } from '../../types/rbac'
import type { PresenceStatus } from '../../types/profile'
const props = withDefaults(
  defineProps<{
    user: User | undefined
    status?: PresenceStatus | undefined
    size?: number
    variant?: 'soft' | 'solid'
  }>(),
  { size: 40, variant: 'soft' },
)
const initials = computed(() =>
  props.user?.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('‌'),
)
const colors = { online: 'bg-success', busy: 'bg-warning', offline: 'bg-stone-400' }
</script>
<template>
  <span
    class="relative inline-grid shrink-0 place-items-center rounded-full font-bold"
    :class="
      variant === 'solid'
        ? 'bg-primary text-white'
        : 'bg-[#E1E9DD] text-primary ring-2 ring-white'
    "
    :style="{ width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.35) + 'px' }"
  >
    <MediaImage
      v-if="user?.avatarUrl"
      :src="user.avatarUrl"
      :alt="user.fullName"
      class="absolute inset-0 size-full rounded-full object-cover"
    />
    <template v-else>{{ initials }}</template>
    <span
      v-if="status"
      class="absolute end-0 bottom-0 size-[28%] rounded-full"
      :class="[colors[status], variant === 'solid' ? 'ring-2 ring-canvas' : 'border-2 border-white']"
    />
  </span>
</template>
