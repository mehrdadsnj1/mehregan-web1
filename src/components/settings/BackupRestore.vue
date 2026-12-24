<script setup lang="ts">
import { DatabaseBackup, Download, Upload, Info } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import { useBackup } from '../../composables/useBackup'
import { isApi } from '../../services/config'
import { slices } from '../../types/backup'
const {
  mode,
  source,
  options,
  snapshot,
  selected,
  available,
  confirming,
  error,
  pending,
  create,
  download,
  upload,
  restore,
} = useBackup()
</script>
<template>
  <BaseCard class="min-w-0">
    <template #header
      ><span class="flex items-center gap-2"
        ><DatabaseBackup class="text-primary" :size="19" />پشتیبان‌گیری و بازیابی موردی</span
      ></template
    >
    <BaseTabs
      v-model="mode"
      :tabs="[
        { value: 'backup', label: 'تهیه پشتیبان' },
        { value: 'restore', label: 'بازیابی انتخابی' },
      ]"
    />
    <div class="my-4 grid gap-3 rounded-lg bg-canvas p-3">
      <BaseSelect v-if="options.length" v-model="source" :options="options" label="نسخه پشتیبان مرجع" />
      <p v-else class="text-muted">هنوز نسخه‌ای ذخیره نشده است.</p>
      <div class="flex flex-wrap gap-2">
        <BaseButton v-if="snapshot" variant="outline" @click="download"
          ><Download :size="16" />دانلود JSON</BaseButton
        >
        <label
          class="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 text-primary focus-within:ring"
          ><Upload :size="16" />بارگذاری فایل JSON<input
            type="file"
            accept=".json,application/json"
            class="sr-only"
            @change="upload"
        /></label>
      </div>
      <p v-if="!isApi" class="text-xs leading-5 text-muted">
        حداکثر ۵ نسخه در مرورگر نگهداری می‌شود. در صورت کمبود فضا، قدیمی‌ترین نسخه‌ها حذف می‌شوند.
      </p>
    </div>
    <div class="mb-3 flex items-center justify-between">
      <strong>بخش‌های انتخابی</strong>
      <BaseButton
        variant="ghost"
        :disabled="!available.length"
        @click="selected = selected.length === available.length ? [] : [...available]"
        >{{
          selected.length === available.length && available.length ? 'لغو انتخاب همه' : 'انتخاب همه'
        }}</BaseButton
      >
    </div>
    <div class="grid gap-2 sm:grid-cols-2">
      <label
        v-for="(slice, id) in slices"
        :key="id"
        class="flex items-center gap-2 rounded-md border p-3 text-xs leading-5"
        :class="[
          selected.includes(id) && 'border-primary/50 bg-primary/5',
          !available.includes(id) && 'opacity-50',
        ]"
      >
        <input
          v-model="selected"
          class="size-4 shrink-0 accent-primary"
          type="checkbox"
          :value="id"
          :disabled="!available.includes(id)"
        />{{ slice.label }}
      </label>
    </div>
    <p class="my-4 flex gap-2 text-xs leading-6 text-muted">
      <Info :size="16" />فقط بخش‌های انتخابی جایگزین می‌شوند. سایر اطلاعات بدون تغییر می‌مانند.
    </p>
    <p v-if="error" class="my-2 text-danger">{{ error }}</p>
    <BaseButton v-if="mode === 'backup'" :disabled="!selected.length || pending" @click="create"
      >تهیه پشتیبان دستی</BaseButton
    >
    <BaseButton
      v-else
      variant="accent"
      :disabled="!snapshot || !selected.length || pending"
      @click="confirming = true"
      >بازیابی موارد انتخاب‌شده ({{ selected.length.toLocaleString('fa-IR') }})</BaseButton
    >
    <BaseModal v-model="confirming" title="تأیید بازیابی">
      <p>اطلاعات فعلی این بخش‌ها جایگزین می‌شود.</p>
      <ul class="my-4 list-inside list-disc">
        <li v-for="id in selected" :key="id">{{ slices[id].label }}</li>
      </ul>
      <p v-if="error" class="mb-2 text-danger">{{ error }}</p>
      <BaseButton variant="danger" :disabled="pending" @click="restore">تأیید و بازیابی</BaseButton
      ><BaseButton variant="ghost" @click="confirming = false">انصراف</BaseButton>
    </BaseModal>
  </BaseCard>
</template>
