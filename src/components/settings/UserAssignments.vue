<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { KeyRound, UserCheck, UserPlus, UserX } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import DataTable from '../ui/DataTable.vue'
import UserCreateDrawer from './UserCreateDrawer.vue'
import ResetPasswordModal from './ResetPasswordModal.vue'
import CredentialsSummaryModal from './CredentialsSummaryModal.vue'
import { useAuth } from '../../stores/auth'
import { useProject } from '../../stores/project'
import { useDomain } from '../../services'
import type { CredentialsHandoff } from '../../services/access'
import { setUserActive, updateAssignments } from '../../services/adapters'
import { useAction } from '../../composables/useAction'
import { jalaliTime } from '../../utils/persian'
import type { RoleId } from '../../types/rbac'

const auth = useAuth()
const project = useProject()
const { data: users } = useDomain('users')
const { data: members } = useDomain('members')
const { run, error, pending } = useAction()

const projectId = ref(project.active?.id ?? '')
const projects = computed(() => project.projects?.map((p) => ({ value: p.id, label: p.name })) ?? [])

const rows = computed(
  () =>
    users.value?.map((user) => {
      const roles =
        members.value?.find((m) => m.projectId === projectId.value && m.userId === user.id)?.roleIds ?? []
      const names =
        auth.roles
          ?.filter((r) => roles.includes(r.id))
          .map((r) => r.name)
          .join('، ') || 'بدون تخصیص'
      return {
        id: user.id,
        fullName: user.fullName,
        username: user.username ?? user.id,
        isActive: user.isActive !== false,
        mustChangePassword: Boolean(user.mustChangePassword),
        lastLogin: user.lastLoginAt ? jalaliTime(user.lastLoginAt) : '—',
        roles,
        names,
      }
    }) ?? [],
)

const open = ref(false)
const selected = ref('')
const assigned = ref<RoleId[]>([])
const createOpen = ref(false)
const resetOpen = ref(false)
const resetTarget = ref({ id: '', fullName: '' })
const summaryOpen = ref(false)
const summary = ref<CredentialsHandoff | null>(null)

const person = computed(() => rows.value.find((u) => u.id === selected.value))
watch(projectId, () => (open.value = false))

function edit(user: (typeof rows.value)[number]) {
  selected.value = user.id
  assigned.value = [...user.roles]
  error.value = ''
  open.value = true
}

function save() {
  return run(async () => {
    await updateAssignments(auth.actor, selected.value, projectId.value, assigned.value)
    open.value = false
  }, 'تخصیص پروژه ذخیره شد.')
}

function openReset(user: (typeof rows.value)[number]) {
  resetTarget.value = { id: user.id, fullName: user.fullName }
  resetOpen.value = true
}

function showCredentials(handoff: CredentialsHandoff) {
  summary.value = handoff
  summaryOpen.value = true
}

function toggleActive(user: (typeof rows.value)[number]) {
  return run(
    () => setUserActive(auth.actor, user.id, !user.isActive),
    user.isActive ? 'حساب کاربری غیرفعال شد.' : 'حساب کاربری فعال شد.',
  )
}
</script>

<template>
  <BaseCard class="min-w-0">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <span>مدیریت کاربران و تخصیص پروژه</span>
        <BaseButton @click="createOpen = true">
          <UserPlus :size="16" />
          <span>افزودن کاربر جدید</span>
        </BaseButton>
      </div>
    </template>

    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <BaseSelect v-model="projectId" label="پروژه" :options="projects" class="w-full max-w-sm" />
      <p v-if="error" class="text-xs text-danger">{{ error }}</p>
    </div>

    <DataTable
      :rows="rows"
      :columns="[
        { key: 'fullName', label: 'نام کاربر' },
        { key: 'username', label: 'نام کاربری' },
        { key: 'isActive', label: 'وضعیت' },
        { key: 'names', label: 'نقش‌های پروژه' },
        { key: 'lastLogin', label: 'آخرین ورود' },
        { key: 'id', label: 'عملیات' },
      ]"
    >
      <template #username="{ row }">
        <span dir="ltr" class="inline-block font-mono text-xs text-muted">{{ row.username }}</span>
      </template>
      <template #isActive="{ row }">
        <div class="flex flex-wrap items-center gap-1.5">
          <StatusBadge :variant="row.isActive ? 'success' : 'danger'">
            {{ row.isActive ? 'فعال' : 'غیرفعال' }}
          </StatusBadge>
          <StatusBadge v-if="row.mustChangePassword" variant="warning">تغییر رمز اجباری</StatusBadge>
        </div>
      </template>
      <template #lastLogin="{ row }">
        <span class="text-xs text-muted tabular-nums">{{ row.lastLogin }}</span>
      </template>
      <template #id="{ row }">
        <div class="flex flex-wrap items-center gap-1.5">
          <BaseButton variant="outline" @click="edit(row)">ویرایش تخصیص</BaseButton>
          <BaseButton variant="ghost" title="بازنشانی رمز عبور" @click="openReset(row)">
            <KeyRound :size="15" />
            <span>بازنشانی رمز</span>
          </BaseButton>
          <BaseButton
            variant="ghost"
            :disabled="pending || row.id === auth.userId"
            :title="row.isActive ? 'غیرفعال‌سازی حساب' : 'فعال‌سازی حساب'"
            @click="toggleActive(row)"
          >
            <UserX v-if="row.isActive" :size="15" class="text-danger" />
            <UserCheck v-else :size="15" class="text-success" />
            <span>{{ row.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی' }}</span>
          </BaseButton>
        </div>
      </template>
    </DataTable>

    <BaseModal v-model="open" :title="'نقش‌های ' + person?.fullName">
      <div class="grid grid-cols-2 gap-3">
        <label v-for="r in auth.roles" :key="r.id" class="flex items-center gap-2">
          <input
            v-model="assigned"
            type="checkbox"
            class="size-4 accent-primary"
            :value="r.id"
            :disabled="
              selected === auth.userId && projectId === auth.actor.projectId && r.id === 'systemAdmin'
            "
          />{{ r.name }}
        </label>
      </div>
      <p class="my-4 text-xs text-muted">برای لغو عضویت در این پروژه، همهٔ نقش‌ها را بردارید.</p>
      <p v-if="error" class="mb-3 text-danger">{{ error }}</p>
      <BaseButton :disabled="pending" @click="save">ذخیره تخصیص</BaseButton>
    </BaseModal>

    <UserCreateDrawer v-model="createOpen" @created="showCredentials" />
    <ResetPasswordModal
      v-model="resetOpen"
      :user-id="resetTarget.id"
      :full-name="resetTarget.fullName"
      @done="showCredentials"
    />
    <CredentialsSummaryModal v-model="summaryOpen" :credentials="summary" />
  </BaseCard>
</template>
