<script setup lang="ts">
import { computed, ref } from 'vue'
import { UsersRound, Phone } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import EmptyState from '../ui/EmptyState.vue'
import UserAvatar from '../ui/UserAvatar.vue'
import { useProjectPresence } from '../../composables/useProjectPresence'
import { filterDirectory } from '../../services/profile'
const { people, online } = useProjectPresence()
const group = ref('all'),
  term = ref('')
const groups = { all: 'همه', online: 'آنلاین', site: 'تیم کارگاه', office: 'دفتر فنی و مدیریت' }
const filtered = computed(() => filterDirectory(people.value, term.value, group.value))
const badge = { online: 'success', busy: 'warning', offline: 'neutral' } as const
const labels = { online: 'آنلاین', busy: 'مشغول', offline: 'آفلاین' }
</script>
<template>
  <BaseCard class="min-w-0">
    <template #header
      ><span class="flex items-center gap-2"
        ><UsersRound class="text-primary" :size="19" />همکاران پروژه</span
      ></template
    >
    <template #actions
      ><div class="flex gap-1">
        <StatusBadge variant="success">{{ online.length.toLocaleString('fa-IR') }} آنلاین</StatusBadge
        ><StatusBadge>{{ (people.length - online.length).toLocaleString('fa-IR') }} آفلاین</StatusBadge>
      </div></template
    >
    <BaseInput
      v-model="term"
      placeholder="جستجوی نام یا سمت همکار"
      aria-label="جستجوی نام یا سمت همکار"
      type="search"
    />
    <div class="my-3 flex flex-wrap gap-1">
      <BaseButton
        v-for="(name, id) in groups"
        :key="id"
        class="rounded-full px-2 text-xs"
        :aria-pressed="group === id"
        :variant="group === id ? 'primary' : 'ghost'"
        @click="group = id"
        >{{ name }}</BaseButton
      >
    </div>
    <ul class="divide-y border-y">
      <li v-for="p in filtered" :key="p.user.id" class="flex items-center gap-3 py-3">
        <UserAvatar :user="p.user" :status="p.status" />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="truncate">{{ p.user.fullName }}</strong><StatusBadge :variant="badge[p.status]">{{
              labels[p.status]
            }}</StatusBadge>
          </div>
          <p class="mt-1 truncate text-xs text-muted">
            {{ p.roleName }}<span v-if="p.status !== 'offline'"> • {{ p.activity }}</span>
          </p>
        </div>
        <a
          v-if="p.user.phone"
          class="rounded border p-2 text-primary hover:bg-surface"
          :aria-label="'تماس با ' + p.user.fullName"
          :href="'tel:' + p.user.phone"
          ><Phone :size="14"
        /></a>
      </li>
    </ul>
    <EmptyState v-if="!filtered.length" />
    <p class="mt-4 text-xs leading-5 text-muted">
      وضعیت حضور اعضای پروژه فعال به‌صورت لحظه‌ای به‌روز می‌شود.
    </p>
  </BaseCard>
</template>
