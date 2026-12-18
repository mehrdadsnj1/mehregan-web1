<script setup lang="ts">
import { computed } from 'vue'
import { Plus, X } from 'lucide-vue-next'
import type { TaskLink } from '../../engines/gantt'
import type { Activity } from '../../engines/ganttLayout'
import BaseButton from '../ui/BaseButton.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'
const links = defineModel<TaskLink[]>({ required: true })
const props = defineProps<{ id: string; list: Activity[]; disabled: boolean; before: boolean }>()
const title = computed(() => (props.before ? 'پیش‌نیاز' : 'پس‌نیاز'))
const side = computed(() => (props.before ? 'predecessorTaskId' : 'successorTaskId'))
const other = computed(() => (props.before ? 'successorTaskId' : 'predecessorTaskId'))
const shown = computed(() => links.value.filter((d) => d[other.value] === props.id))
const choices = computed(() => [
  { value: '', label: 'انتخاب فعالیت' },
  ...props.list.filter((a) => a.id !== props.id).map((a) => ({ value: a.id, label: a.label })),
])
const types = [
  { value: 'FS', label: 'FS' },
  { value: 'SS', label: 'SS' },
]
function add() {
  links.value.push({
    predecessorTaskId: props.before ? '' : props.id,
    successorTaskId: props.before ? props.id : '',
    type: 'FS',
    lagDays: 0,
  })
}
</script>
<template>
  <div class="grid min-w-0 gap-2 border-t pt-2">
    <div class="flex items-center justify-between">
      <strong>{{ title }}ها</strong>
      <BaseButton v-if="!disabled" variant="ghost" @click="add"
        ><Plus :size="14" />افزودن {{ title }}</BaseButton
      >
    </div>
    <p v-if="!shown.length" class="text-xs text-muted">رابطه‌ای ندارد</p>
    <div v-for="(d, i) in shown" :key="i" class="grid min-w-0 gap-2 rounded-lg bg-canvas p-2">
      <BaseSelect
        v-model="d[side]"
        :aria-label="title"
        :options="choices"
        :disabled="disabled || d.type === 'FF'"
        class="min-w-0"
      />
      <div class="flex items-end gap-3">
        <BaseSelect
          v-if="d.type !== 'FF'"
          :model-value="d.type"
          label="نوع رابطه"
          :options="types"
          :disabled="disabled"
          @update:model-value="d.type = $event === 'SS' ? 'SS' : 'FS'"
        />
        <span v-else class="p-2">FF</span>
        <div class="w-24 text-xs text-muted">
          تأخیر (روز)
          <BaseNumber
            v-model="d.lagDays"
            label="تأخیر (روز)"
            integer
            signed
            :disabled="disabled || d.type === 'FF'"
          />
        </div>
        <BaseButton
          v-if="!disabled && d.type !== 'FF'"
          variant="ghost"
          class="ms-auto"
          :aria-label="'حذف ' + title"
          @click="links.splice(links.indexOf(d), 1)"
          ><X :size="16"
        /></BaseButton>
      </div>
    </div>
  </div>
</template>
