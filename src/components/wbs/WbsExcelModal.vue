<script setup lang="ts">
import { ref } from 'vue'
import { FileDown, FileUp } from 'lucide-vue-next'
import { useWbsExcel } from '../../composables/useWbsExcel'
import type { MasterWbs } from '../../composables/useMasterWbs'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
const props = defineProps<{ workspace: MasterWbs; dirty: boolean }>()
const open = defineModel<boolean>({ required: true })
const { access, busy } = props.workspace
const { download, choose, working, error, preview, apply } = useWbsExcel(props.workspace)
const filename = ref('')
async function confirm() {
  if (await apply()) open.value = false
}
function change(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  filename.value = file.name
  void choose(file)
  input.value = ''
}
</script>
<template>
  <BaseModal v-model="open" title="ورود / خروجی اکسل WBS">
    <div class="grid gap-4">
      <p class="text-sm leading-6 text-muted">
        برای دریافت الگو، بانک ذخیره‌شده را دانلود کنید. شناسه‌های قبلی و عنوان ستون‌ها را در هر چهار برگه حفظ
        کنید.
      </p>
      <BaseButton variant="outline" :disabled="busy || working" @click="download"
        ><FileDown :size="17" />دانلود فایل اکسل</BaseButton
      >
      <p v-if="dirty" class="text-muted">پیش از ورود فایل، تغییرات فعالیت را ذخیره یا بازنشانی کنید.</p>
      <template v-else-if="access.update || access.create">
        <label class="grid min-w-0 cursor-pointer gap-3 border-t pt-4">
          <span class="flex items-center gap-2 font-medium"
            ><FileUp :size="17" />انتخاب فایل اکسل برای ورود</span
          >
          <input
            type="file"
            accept=".xlsx"
            class="peer sr-only"
            aria-label="انتخاب فایل اکسل برای ورود"
            :disabled="busy || working"
            @change="change"
          />
          <span
            class="truncate rounded-md border border-dashed bg-canvas p-3 text-center text-xs text-muted peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
          >
            <bdi v-if="filename" dir="auto">{{ filename }}</bdi>
            <template v-else>فایل ‎.xlsx تا ۵ مگابایت</template>
          </span>
        </label>
        <div v-if="preview" class="grid gap-3 rounded-lg bg-canvas p-3 leading-6">
          <p>
            افزودن {{ fa(preview.changes.created) }}، ویرایش {{ fa(preview.changes.updated) }} و حذف
            {{ fa(preview.changes.deleted) }} مورد
          </p>
          <p v-if="preview.changes.changedLinks">روابط فعالیت‌ها تغییر می‌کند.</p>
          <p class="text-xs text-muted">
            محتوای فایل جایگزین کل بانک می‌شود. موارد غایب در فایل حذف خواهند شد.
          </p>
          <BaseButton :disabled="busy || working" @click="confirm">تأیید و ورود فایل</BaseButton>
        </div>
      </template>
      <p v-if="working" role="status">در حال پردازش فایل…</p>
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
    </div>
  </BaseModal>
</template>
