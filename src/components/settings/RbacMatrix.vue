<script setup lang="ts">
import { ref } from 'vue'
import { LockKeyhole, Plus, Save, Trash2 } from 'lucide-vue-next'
import DataTable from '../ui/DataTable.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseModal from '../ui/BaseModal.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import { useRbac } from '../../composables/useRbac'
import { modules, columns, builtIn } from '../../services/permissions'
const { auth, draft, selected, choices, checked, toggle, save, create, remove, error, pending } = useRbac()
const headers = [
  { key: 'name' as const, label: 'ماژول / قابلیت سامانه' },
  ...columns.map((col) => ({ slot: col.actions[0], label: col.label, center: true })),
]
const adding = ref(false),
  name = ref('')
function openRoleDialog() {
  error.value = ''
  adding.value = true
}
async function add() {
  if (await create(name.value)) {
    adding.value = false
    name.value = ''
  }
}
</script>
<template>
  <BaseCard v-if="draft" class="min-w-0">
    <template #header>ماتریس سطوح دسترسی و کنترل نقش‌ها</template>
    <template #actions
      ><BaseButton variant="outline" class="shrink-0" @click="openRoleDialog"
        ><Plus :size="16" />تعریف نقش جدید</BaseButton
      ></template
    >
    <div class="mb-5 flex flex-wrap gap-1 rounded-lg bg-canvas p-1.5">
      <BaseButton
        v-for="r in auth.roles"
        :key="r.id"
        :variant="selected === r.id ? 'primary' : 'ghost'"
        :aria-pressed="selected === r.id"
        @click="selected = r.id"
        >{{ r.name }}</BaseButton
      >
    </div>
    <DataTable :rows="modules" :columns="headers" class="rounded-lg border">
      <template #name="{ row }">
        <span class="font-medium">{{ row.name }}</span>
        <LockKeyhole v-if="row.id === 'settings'" class="ms-1 inline text-muted" :size="14" />
        <small v-if="auth.disabled?.includes(row.id)" class="text-muted"> (غیرفعال)</small>
      </template>
      <template v-for="col in columns" :key="col.label" #[col.actions[0]]="{ row }">
        <BaseToggle
          :aria-label="row.name + '، ' + col.label"
          :disabled="row.id === 'settings' || auth.disabled?.includes(row.id)"
          :model-value="row.id === 'settings' ? selected === 'systemAdmin' : checked(row.id, col)"
          @update:model-value="toggle(row.id, col, !!$event)"
        />
      </template>
    </DataTable>
    <div class="mt-5 flex flex-wrap items-end gap-3">
      <BaseSelect v-model="draft.landing" label="داشبورد پیش‌فرض" :options="choices" class="min-w-48" />
      <BaseButton class="sm:ms-3" :disabled="pending" @click="save"
        ><Save :size="16" />ذخیره دسترسی‌ها</BaseButton
      >
      <BaseButton v-if="!builtIn(selected)" variant="ghost" class="text-danger" @click="remove"
        ><Trash2 :size="16" />حذف نقش</BaseButton
      >
    </div>
    <BaseModal v-model="adding" title="تعریف نقش جدید">
      <form class="grid gap-4" @submit.prevent="add">
        <BaseInput v-model="name" required maxlength="45" label="نام نقش" autofocus />
        <p v-if="error" class="text-danger">{{ error }}</p>
        <BaseButton type="submit" :disabled="pending">ایجاد نقش</BaseButton>
      </form>
    </BaseModal>
  </BaseCard>
</template>
