<script setup lang="ts">
import { FileDown, FileUp, FileSpreadsheet } from 'lucide-vue-next'
import type { Wizard } from '../../composables/useProjectWizard'
import { useBoqExcel } from '../../composables/useBoqExcel'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import { fa } from '../../utils/persian'
const { wizard } = defineProps<{ wizard: Wizard }>()
const { editable } = wizard
const { working, error, preview, filename, open, choose, apply, download } = useBoqExcel(wizard)
function change(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) void choose(file)
  input.value = ''
}
</script>
<template>
  <div class="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-canvas p-4">
    <div class="flex items-center gap-3">
      <FileSpreadsheet class="text-success" :size="26" />
      <div>
        <h3 class="font-bold">فایل اکسل متره</h3>
        <p class="mt-1 text-xs leading-5 text-muted">
          هر تیپ یک برگه دارد. خانه خالی بدون تغییر می‌ماند و صفر مقدار را پاک می‌کند.
        </p>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton variant="outline" :disabled="working" @click="download"
        ><FileDown :size="16" />دانلود فایل خام اکسل متره</BaseButton
      >
      <label v-if="editable" class="relative">
        <input
          type="file"
          class="peer sr-only"
          accept=".xlsx"
          :disabled="working"
          aria-label="بارگذاری فایل اکسل متره"
          @change="change"
        />
        <span
          class="flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 font-medium text-card peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
        >
          <FileUp :size="16" />بارگذاری فایل اکسل متره</span
        >
      </label>
    </div>
    <p v-if="working && !open" role="status">در حال ساخت فایل…</p>
    <p v-if="error && !open" role="alert" class="text-danger">{{ error }}</p>
  </div>
  <BaseModal v-model="open" title="پیش‌نمایش متره اکسل">
    <p class="mb-3 truncate text-muted" dir="auto">{{ filename }}</p>
    <p v-if="working" role="status">در حال بررسی فایل…</p>
    <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
    <template v-if="preview.length">
      <strong>{{ fa(preview.length) }} مقدار برای اعمال در پیش‌نویس</strong>
      <div class="my-4 max-h-[45vh] overflow-auto rounded-lg border">
        <div
          v-for="(row, i) in preview"
          :key="i"
          class="flex items-center justify-between gap-3 border-b p-3 text-xs"
        >
          <span>{{ row.label }}</span>
          <b class="shrink-0" :class="row.quantity.value ? 'text-primary' : 'text-danger'">
            {{ row.quantity.value ? fa(row.quantity.value) + ' ' + row.quantity.unit : 'پاک کردن' }}
          </b>
        </div>
      </div>
    </template>
    <div class="mt-4 flex justify-end gap-2">
      <BaseButton variant="ghost" @click="open = false">انصراف</BaseButton>
      <BaseButton v-if="editable && preview.length" :disabled="working || !!error" @click="apply"
        >اعمال مقادیر متره</BaseButton
      >
    </div>
  </BaseModal>
</template>
