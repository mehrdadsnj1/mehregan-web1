<script setup lang="ts">
import { uuid } from '../../utils/crypto'
import { mediaSrc } from '../../services/mediaUrl'
import { computed, ref } from 'vue'
import { Camera, X } from 'lucide-vue-next'
import type { DailyReportMedia, DailyTaskLog } from '../../types/dailyReport'
import { compress } from '../../composables/useImageUpload'
import { photoLimit } from '../../engines/dailyReportRules'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
const props = defineProps<{ log: DailyTaskLog }>()
const media = defineModel<DailyReportMedia[]>({ required: true })
const busy = defineModel<boolean>('busy', { required: true })
const visible = computed(() => media.value.filter((m) => m.taskId === props.log.taskId))
const error = ref(''),
  fileInput = ref<HTMLInputElement>()
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length || busy.value) return
  error.value = ''
  if (media.value.length + files.length > photoLimit) {
    error.value = 'در هر گزارش حداکثر ۴ تصویر مجاز است.'
    return
  }
  busy.value = true
  try {
    const next: DailyReportMedia[] = []
    for (const file of files) {
      const imageUrl = await compress(file, 'sitePhoto')
      next.push({
        id: uuid(),
        imageUrl,
        caption: props.log.title ?? '',
        taskId: props.log.taskId,
        location: { ...props.log.location },
      })
    }
    media.value = [...media.value, ...next]
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section class="grid gap-2 border-t pt-3">
    <div class="flex items-center justify-between">
      <b>تصاویر فعالیت</b><span class="text-xs text-muted">{{ fa(media.length) }} از ۴ تصویر گزارش</span>
    </div>
    <div v-for="m in visible" :key="m.id" class="flex items-center gap-2">
      <img :src="mediaSrc(m.imageUrl)" :alt="m.caption" class="size-18 rounded object-cover" />
      <BaseInput v-model="m.caption" label="شرح تصویر" />
      <BaseButton variant="ghost" aria-label="حذف تصویر" @click="media = media.filter((i) => i.id !== m.id)"
        ><X :size="18"
      /></BaseButton>
    </div>
    <input
      ref="fileInput"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      multiple
      hidden
      @change="upload"
    />
    <BaseButton variant="outline" :disabled="busy || media.length >= photoLimit" @click="fileInput?.click()"
      ><Camera :size="16" />{{ busy ? 'در حال فشرده‌سازی…' : 'افزودن تصویر' }}</BaseButton
    >
    <span v-if="error" role="alert" class="text-danger">{{ error }}</span>
  </section>
</template>
