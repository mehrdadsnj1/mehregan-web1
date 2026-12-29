<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { AlertTriangle, Trash2 } from 'lucide-vue-next'
import { deleteProject } from '../../services/adapters'
import { useAuth } from '../../stores/auth'
import { useProject } from '../../stores/project'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'

const props = defineProps<{
  modelValue: boolean
  projectId: string
  projectName: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  deleted: [projectId: string]
}>()

const auth = useAuth()
const project = useProject()
const cache = useQueryClient()
const busy = ref(false)
const error = ref('')

watch(
  () => props.modelValue,
  (open) => {
    if (open) error.value = ''
  },
)

function close() {
  if (busy.value) return
  emit('update:modelValue', false)
}

async function confirmDelete() {
  if (busy.value || !props.projectId) return
  busy.value = true
  error.value = ''
  try {
    await deleteProject(auth.actor, props.projectId)
    await cache.invalidateQueries({ queryKey: ['mehregan'] })
    if (project.selected === props.projectId) {
      const next = project.projects?.find((p) => p.id !== props.projectId)
      project.selected = next?.id ?? ''
    }
    emit('update:modelValue', false)
    emit('deleted', props.projectId)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'حذف پروژه انجام نشد.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BaseModal :model-value="modelValue" title="حذف پروژه" @update:model-value="close">
    <div class="grid gap-4">
      <div class="flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
        <AlertTriangle :size="18" class="mt-0.5 shrink-0" />
        <p class="leading-6">
          آیا از حذف کامل پروژه <strong class="font-bold">{{ projectName || projectId }}</strong> مطمئن
          هستید؟ همه فعالیت‌ها، زمان‌بندی، گزارش‌های روزانه، اسناد انبار و صورت‌وضعیت‌های مرتبط با این پروژه
          به‌صورت دائمی حذف می‌شوند و این عملیات قابل بازگشت نیست.
        </p>
      </div>

      <p v-if="error" role="alert" class="text-sm text-danger">{{ error }}</p>

      <div class="flex items-center justify-end gap-2">
        <BaseButton variant="ghost" :disabled="busy" @click="close">انصراف</BaseButton>
        <BaseButton variant="danger" :disabled="busy" data-testid="confirm-delete-project" @click="confirmDelete">
          <Trash2 :size="16" />{{ busy ? 'در حال حذف…' : 'حذف دائمی پروژه' }}
        </BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
