<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import DataTable from '../ui/DataTable.vue'
import { useAuth } from '../../stores/auth'
import { useProject } from '../../stores/project'
import { useDomain } from '../../services'
import { updateAssignments } from '../../services/access'
import { useAction } from '../../composables/useAction'
import type { RoleId } from '../../types/rbac'
const auth = useAuth(),
  project = useProject()
const { data: users } = useDomain('users'),
  { data: members } = useDomain('members')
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
      return { id: user.id, fullName: user.fullName, roles, names }
    }) ?? [],
)
const open = ref(false),
  selected = ref(''),
  assigned = ref<RoleId[]>([])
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
</script>
<template>
  <BaseCard class="min-w-0">
    <template #header>کاربران و نقش‌های پروژه</template>
    <BaseSelect v-model="projectId" label="پروژه" :options="projects" class="mb-4 max-w-sm" />
    <DataTable
      :rows="rows"
      :columns="[
        { key: 'fullName', label: 'نام کاربر' },
        { key: 'names', label: 'نقش‌های پروژه' },
        { key: 'id', label: 'عملیات' },
      ]"
    >
      <template #id="{ row }"
        ><BaseButton variant="outline" @click="edit(row)">ویرایش تخصیص</BaseButton></template
      >
    </DataTable>
    <BaseModal v-model="open" :title="'نقش‌های ' + person?.fullName">
      <div class="grid grid-cols-2 gap-3">
        <label v-for="r in auth.roles" :key="r.id" class="flex items-center gap-2"
          ><input
            v-model="assigned"
            type="checkbox"
            class="size-4 accent-primary"
            :value="r.id"
            :disabled="
              selected === auth.userId && projectId === auth.actor.projectId && r.id === 'systemAdmin'
            "
          />{{ r.name }}</label
        >
      </div>
      <p class="my-4 text-xs text-muted">برای لغو عضویت در این پروژه، همهٔ نقش‌ها را بردارید.</p>
      <p v-if="error" class="mb-3 text-danger">{{ error }}</p>
      <BaseButton :disabled="pending" @click="save">ذخیره تخصیص</BaseButton>
    </BaseModal>
  </BaseCard>
</template>
