<script setup lang="ts">
import { ref, watch } from 'vue'
import BaseNumber from '../ui/BaseNumber.vue'
import { fa } from '../../utils/persian'
const props = defineProps<{ crews: number; limit: number; label: string }>()
const emit = defineEmits<{ save: [crews: number] }>()
const count = ref(props.crews)
function reset() {
  count.value = props.crews
}
watch(() => props.crews, reset)
function commit() {
  if (count.value !== props.crews) emit('save', count.value)
  reset()
}
</script>
<template>
  <div class="mx-auto w-12" :title="'سقف اکیپ ' + fa(limit)" @click.stop @keydown.stop>
    <BaseNumber
      v-model="count"
      integer
      :label="'تعداد اکیپ ' + label"
      @focus="($event.target as HTMLInputElement).select()"
      @blur="commit"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
      @keydown.esc="reset"
    />
  </div>
</template>
<style scoped>
:deep(input) {
  padding: 0.25rem;
  font-size: 0.8rem;
}
</style>
