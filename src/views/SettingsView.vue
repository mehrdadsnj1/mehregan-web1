<script setup lang="ts">
import { ref } from 'vue'
import { ShieldCheck } from 'lucide-vue-next'
import BaseCard from '../components/ui/BaseCard.vue'
import BaseTabs from '../components/ui/BaseTabs.vue'
import StatusBadge from '../components/ui/StatusBadge.vue'
import RbacMatrix from '../components/settings/RbacMatrix.vue'
import BackupRestore from '../components/settings/BackupRestore.vue'
import UserAssignments from '../components/settings/UserAssignments.vue'
import SystemModules from '../components/settings/SystemModules.vue'
import { useAuth } from '../stores/auth'
const auth = useAuth()
const tab = ref('roles')
const tabs = [
  { value: 'roles', label: 'سطوح دسترسی و نقش‌ها (RBAC)' },
  { value: 'backup', label: 'پشتیبان‌گیری و بازیابی موردی' },
  { value: 'users', label: 'مدیریت کاربران و تخصیص پروژه' },
  { value: 'modules', label: 'ماژول‌ها و توسعه سامانه' },
]
</script>
<template>
  <div v-if="auth.can('settings.read')" class="mx-auto grid min-w-0 max-w-[1440px] grid-cols-1 gap-5 pb-24">
    <BaseCard>
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <h2 class="text-lg font-bold">تنظیمات و مدیریت هسته سامانه</h2>
        <StatusBadge variant="gold"><ShieldCheck :size="16" />دسترسی انحصاری مدیر سامانه</StatusBadge>
      </div>
      <BaseTabs v-model="tab" :tabs="tabs" />
    </BaseCard>
    <RbacMatrix v-if="tab === 'roles'" />
    <UserAssignments v-else-if="tab === 'users'" />
    <div v-else class="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-12">
      <BackupRestore :class="tab === 'backup' ? 'xl:col-span-7' : 'order-2 xl:col-span-5'" />
      <SystemModules :class="tab === 'modules' ? 'xl:col-span-7' : 'xl:col-span-5'" />
    </div>
  </div>
</template>
