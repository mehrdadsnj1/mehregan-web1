<script setup lang="ts">
import { nextTick, ref } from 'vue'
import BaseNumber from '../ui/BaseNumber.vue'
import { fa } from '../../utils/persian'
const props = defineProps<{ crews: number; limit: number; label: string }>()
const emit = defineEmits<{ save: [crews: number] }>()
const editing = ref(false)
const count = ref(props.crews)
const host = ref<HTMLElement>()
async function open() {
  count.value = props.crews
  editing.value = true
  await nextTick()
  const input = host.value?.querySelector('input')
  input?.focus()
  input?.select()
}
function cancel() {
  count.value = props.crews
  editing.value = false
}
function commit() {
  if (!editing.value) return
  editing.value = false
  if (count.value !== props.crews) emit('save', count.value)
}
</script>
<template>
  <div ref="host" class="mx-auto w-12" :title="'سقف اکیپ ' + fa(limit)" @click.stop @keydown.stop>
    <BaseNumber
      v-if="editing"
      v-model="count"
      integer
      :label="'تعداد اکیپ ' + label"
      @blur="commit"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
      @keydown.esc="cancel"
    />
    <button
      v-else
      type="button"
      class="inline-flex h-7 w-full items-center justify-center rounded border border-transparent text-xs hover:border-border hover:bg-canvas"
      :aria-label="'تعداد اکیپ ' + label"
      @click="open"
    >
      {{ fa(crews) }}
    </button>
  </div>
</template>
<style scoped>
:deep(input) {
  padding: 0.25rem;
  font-size: 0.8rem;
}
</style>
