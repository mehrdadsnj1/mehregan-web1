<script setup lang="ts">
import { ClipboardCheck, PackageOpen, ReceiptText, ShoppingCart, Users } from 'lucide-vue-next'
import type { DashboardEvent } from '../../types/dashboard'
import type { Colleague } from '../../types/profile'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import EmptyState from '../ui/EmptyState.vue'
import UserAvatar from '../ui/UserAvatar.vue'
import StatusBadge from '../ui/StatusBadge.vue'

defineProps<{ online: Colleague[]; events: DashboardEvent[] | null }>()
const icons = {
  movement: PackageOpen,
  purchase: ShoppingCart,
  statement: ReceiptText,
  report: ClipboardCheck,
}
</script>
<template>
  <BaseCard>
    <template #header>
      <h2 class="flex items-center gap-2">
        <Users :size="18" class="text-primary" />وضعیت تیم پروژه<span v-if="events">و آخرین رویدادها</span>
      </h2>
      <RouterLink to="/profile" class="shrink-0"
        ><StatusBadge variant="success">{{ fa(online.length) }} آنلاین</StatusBadge></RouterLink
      >
    </template>
    <div class="grid gap-5" :class="events && 'lg:grid-cols-2'">
      <div v-if="online.length" class="grid max-h-64 content-start gap-4 overflow-y-auto sm:grid-cols-2">
        <div v-for="person in online" :key="person.user.id" class="flex min-w-0 items-center gap-3 p-1">
          <UserAvatar :user="person.user" :status="person.status" :size="36" />
          <div class="min-w-0">
            <strong class="text-[13px]">{{ fa(person.user.fullName) }}</strong>
            <p class="mt-1 truncate text-xs text-muted" :title="person.activity">
              {{ person.roleName }} · {{ fa(person.activity) }}
            </p>
          </div>
        </div>
      </div>
      <EmptyState v-else title="همکاری آنلاین نیست">
        <RouterLink to="/profile" class="text-primary">فهرست اعضای پروژه</RouterLink>
      </EmptyState>
      <ol v-if="events?.length" class="divide-y border-t pt-3 lg:border-s lg:border-t-0 lg:ps-5 lg:pt-0">
        <li
          v-for="event in events"
          :key="event.kind + event.id"
          class="flex items-center gap-2 py-2.5 text-xs"
        >
          <component :is="icons[event.kind]" :size="15" class="text-primary" />
          <span class="grow">{{ fa(event.title) }}</span>
          <bdi class="shrink-0 text-muted" dir="ltr">{{ fa(event.date) }}</bdi>
        </li>
      </ol>
      <EmptyState v-else-if="events" title="رویدادی برای نمایش ثبت نشده" />
    </div>
  </BaseCard>
</template>
