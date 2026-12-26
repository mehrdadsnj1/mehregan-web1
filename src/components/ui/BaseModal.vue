<script setup lang="ts">
import { ref, watchEffect, useId } from 'vue'
import { X } from 'lucide-vue-next'
const open = defineModel<boolean>({ required: true })
defineProps<{ title: string; drawer?: boolean }>()
const el = ref<HTMLDialogElement>()
const id = useId()
watchEffect(
  () => {
    const dialog = el.value
    if (!dialog) return
    if (typeof dialog.showModal !== 'function') dialog.toggleAttribute('open', open.value)
    else if (open.value) dialog.showModal()
    else dialog.close()
  },
  { flush: 'post' },
)
</script>
<template>
  <dialog
    ref="el"
    :aria-labelledby="id"
    class="w-[min(92vw,460px)] bg-card text-ink backdrop:bg-ink/35"
    :class="drawer ? 'ms-0 me-auto h-dvh max-h-none' : 'm-auto rounded-lg'"
    @close="open = false"
    @click.self="open = false"
  >
    <div class="min-h-full">
      <header class="flex items-center justify-between border-b p-4">
        <h2 :id="id" class="font-bold">{{ title }}</h2>
        <button aria-label="بستن" type="button" @click="open = false"><X :size="18" /></button>
      </header>
      <div class="p-4"><slot /></div>
    </div>
  </dialog>
</template>
