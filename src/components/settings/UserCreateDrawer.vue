<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Eye, EyeOff, RefreshCw } from 'lucide-vue-next'
import BaseDrawer from '../ui/BaseDrawer.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import { useAuth } from '../../stores/auth'
import { useProject } from '../../stores/project'
import { useAction } from '../../composables/useAction'
import type { CredentialsHandoff } from '../../services/access'
import { createUser } from '../../services/adapters'
import { generateSecurePassword } from '../../utils/password'
import type { RoleId } from '../../types/rbac'

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ created: [CredentialsHandoff] }>()

const auth = useAuth()
const project = useProject()
const { run, error, pending } = useAction()

const fullName = ref('')
const username = ref('')
const password = ref('')
const phone = ref('')
const email = ref('')
const roleId = ref<RoleId>('siteSupervisor')
const projectIds = ref<string[]>([])
const isActive = ref(true)
const mustChangePassword = ref(true)
const showPassword = ref(true)

const roleOptions = computed(
  () => auth.roles?.map((r) => ({ value: r.id, label: r.name })) ?? [],
)

watch(open, (isOpen) => {
  if (!isOpen) return
  fullName.value = ''
  username.value = ''
  password.value = generateSecurePassword()
  phone.value = ''
  email.value = ''
  roleId.value = (auth.roles?.find((r) => r.id === 'siteSupervisor')?.id ??
    auth.roles?.[0]?.id ??
    'siteSupervisor') as RoleId
  projectIds.value = project.active?.id ? [project.active.id] : []
  isActive.value = true
  mustChangePassword.value = true
  showPassword.value = true
  error.value = ''
})

function toggleProject(id: string) {
  projectIds.value = projectIds.value.includes(id)
    ? projectIds.value.filter((p) => p !== id)
    : [...projectIds.value, id]
}

function submit() {
  return run(async () => {
    const handoff = await createUser(auth.actor, {
      fullName: fullName.value,
      username: username.value,
      password: password.value,
      ...(phone.value.trim() ? { phone: phone.value.trim() } : {}),
      ...(email.value.trim() ? { email: email.value.trim() } : {}),
      roleId: roleId.value,
      projectIds: projectIds.value,
      isActive: isActive.value,
      mustChangePassword: mustChangePassword.value,
    })
    open.value = false
    emit('created', handoff)
  }, 'کاربر جدید با موفقیت ایجاد شد.')
}
</script>

<template>
  <BaseDrawer v-model="open" title="افزودن کاربر جدید">
    <form class="flex flex-col gap-4 text-sm" novalidate @submit.prevent="submit">
      <BaseInput v-model="fullName" label="نام و نام خانوادگی" placeholder="مثلاً: محمدرضا کریمی" />

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BaseInput
          v-model="phone"
          label="شماره موبایل (اختیاری)"
          dir="ltr"
          class="text-end tabular-nums"
          placeholder="09123456789"
        />
        <BaseInput
          v-model="email"
          label="ایمیل (اختیاری)"
          dir="ltr"
          class="text-end"
          placeholder="user@example.com"
        />
      </div>

      <BaseInput
        v-model="username"
        label="نام کاربری یکتا (لاتین)"
        dir="ltr"
        class="text-end font-mono"
        placeholder="m.karimi"
      />

      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="new-user-password" class="text-sm font-medium">رمز عبور اولیه</label>
          <button
            type="button"
            class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            @click="password = generateSecurePassword()"
          >
            <RefreshCw :size="13" />تولید رمز امن
          </button>
        </div>
        <div class="relative">
          <input
            id="new-user-password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            dir="ltr"
            class="w-full rounded border bg-card py-2 pe-3 ps-10 text-end font-mono text-sm"
          />
          <button
            type="button"
            aria-label="نمایش یا مخفی کردن رمز عبور"
            class="absolute inset-y-0 start-1.5 flex items-center px-1.5 text-muted hover:text-ink"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" :size="16" />
            <Eye v-else :size="16" />
          </button>
        </div>
      </div>

      <BaseSelect
        :model-value="roleId"
        label="نقش کاربری"
        :options="roleOptions"
        @update:model-value="roleId = $event as RoleId"
      />

      <fieldset class="grid gap-2 rounded-lg border bg-canvas p-3">
        <legend class="px-1 text-xs font-medium text-muted">پروژه‌های تخصیص‌یافته</legend>
        <label v-for="p in project.projects" :key="p.id" class="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            class="size-4 accent-primary"
            :checked="projectIds.includes(p.id)"
            @change="toggleProject(p.id)"
          />
          <span>{{ p.name }}</span>
        </label>
      </fieldset>

      <div class="grid gap-2">
        <label class="flex items-center justify-between gap-3 rounded-md border bg-canvas px-3 py-2.5 text-xs">
          <span>وضعیت حساب فعال</span>
          <BaseToggle v-model="isActive" aria-label="وضعیت حساب فعال" />
        </label>
        <label class="flex items-center justify-between gap-3 rounded-md border bg-canvas px-3 py-2.5 text-xs">
          <span>الزام به تغییر رمز عبور در اولین ورود</span>
          <BaseToggle v-model="mustChangePassword" aria-label="الزام به تغییر رمز عبور در اولین ورود" />
        </label>
      </div>

      <p v-if="error" class="text-xs text-danger">{{ error }}</p>

      <div class="flex justify-end gap-2 pt-2">
        <BaseButton variant="ghost" @click="open = false">انصراف</BaseButton>
        <BaseButton type="submit" :disabled="pending">ایجاد کاربر</BaseButton>
      </div>
    </form>
  </BaseDrawer>
</template>
