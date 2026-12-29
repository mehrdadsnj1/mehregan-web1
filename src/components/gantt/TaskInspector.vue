<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import type { Project, TaskDependency } from '../../types/project'
import type { GanttChange, TaskLink } from '../../engines/gantt'
import { newTaskId, touchesTask } from '../../engines/gantt'
import { floorLabel, projectFloors, type Activity } from '../../engines/ganttLayout'
import { spaceLabel } from '../../engines/boq'
import { fa, faQuantity } from '../../utils/persian'
import { useAuth } from '../../stores/auth'
import BaseDrawer from '../ui/BaseDrawer.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import DependencyEditor from './DependencyEditor.vue'
import GateChecklist from './GateChecklist.vue'

const props = defineProps<{
  project: Project
  item: Activity | undefined
  list: Activity[]
  dependencies: readonly TaskDependency[]
  locked: boolean
  error: string
}>()
const emit = defineEmits<{ close: []; save: [change: GanttChange] }>()
const auth = useAuth()
const task = props.item?.task
const id = task?.id ?? newTaskId
const manual = !task || task.source === 'manual'
const title = task ? 'جزئیات فعالیت' : 'افزودن فعالیت دستی'
const editable = computed(() => !props.locked && auth.can(task ? 'gantt.update' : 'gantt.create'))
const name = ref('')
const crews = ref(task?.crews ?? 1)
const limit = Math.min(task?.maxCrews ?? Infinity, props.project.execution?.maxCrews ?? 1)
const offset = ref(task?.startOffset ?? 0)
const duration = ref(props.item?.timing.durationDays ?? 1)
const fixed = ref(manual || !!task?.durationOverride)
const deleting = ref(false)
const floors = projectFloors(props.project)
const floorOptions = floors.map((f) => ({ label: floorLabel(f), value: f.id }))
const floorId = ref(floors[0]?.id ?? '')
const units = computed(() => floors.find((f) => f.id === floorId.value)?.units ?? [])
const unitId = ref(units.value[0]?.id ?? '')
const unitOptions = computed(() => units.value.map((u) => ({ label: fa(u.label), value: u.id })))
const spaces = computed(() => {
  const unit = units.value.find((u) => u.id === unitId.value)
  return (
    props.project.unitTypes
      .find((t) => t.id === unit?.unitTypeId)
      ?.spaces.map((s) => ({ label: fa(spaceLabel(s)), value: s.id })) ?? []
  )
})
const spaceId = ref(spaces.value[0]?.value ?? '')
watch(units, () => (unitId.value = units.value[0]?.id ?? ''))
watch(spaces, () => (spaceId.value = spaces.value[0]?.value ?? ''))
const links = ref<TaskLink[]>(
  props.dependencies.filter((d) => d.source !== 'capacity' && touchesTask(d, id)).map(({ source: _, ...d }) => d),
)
const valid = computed(
  () =>
    Number.isSafeInteger(crews.value) &&
    crews.value > 0 &&
    crews.value <= limit &&
    (!fixed.value || (Number.isSafeInteger(duration.value) && duration.value > 0)) &&
    Number.isSafeInteger(offset.value) &&
    offset.value >= 0 &&
    links.value.every((d) => Number.isSafeInteger(d.lagDays) && d.predecessorTaskId && d.successorTaskId) &&
    (task || (name.value.trim() && spaceId.value)),
)
function save() {
  if (!valid.value || !editable.value) return
  const input = { crews: crews.value, startOffset: offset.value || null, links: links.value }
  if (task)
    emit('save', {
      kind: 'update',
      id,
      input: { ...input, durationOverride: fixed.value ? duration.value : null },
    })
  else
    emit('save', {
      kind: 'create',
      input: {
        ...input,
        name: name.value,
        durationOverride: duration.value,
        location: { floorId: floorId.value, unitId: unitId.value, spaceId: spaceId.value },
      },
    })
}
</script>
<template>
  <BaseDrawer :model-value="true" :title="title" @update:model-value="!$event && emit('close')">
    <form class="grid min-w-0 gap-4" @submit.prevent="save">
      <template v-if="item">
        <h3 class="font-bold">{{ item.label }}</h3>
        <div class="flex flex-wrap gap-2 text-xs">
          <StatusBadge v-if="item.timing.isCritical" variant="danger">مسیر بحرانی</StatusBadge>
          <StatusBadge>{{ fa(item.timing.startDate) }} تا {{ fa(item.timing.finishDate) }}</StatusBadge>
          <StatusBadge>{{ fa(item.timing.durationDays) }} روز کاری</StatusBadge>
          <StatusBadge v-if="item.task.isMilestone" variant="gold">نقطه عطف</StatusBadge>
          <StatusBadge v-else-if="!manual">
            {{ faQuantity(item.task.volume.exactValue ?? item.task.volume.value, item.task.volume.unit) }}
          </StatusBadge>
          <StatusBadge v-if="item.task.catalogWbsCode" dir="ltr">{{ item.code }}</StatusBadge>
          <StatusBadge v-if="item.task.durationMode === 'rate_based' && item.task.dailyRate">
            راندمان {{ faQuantity(item.task.dailyRate, item.task.volume.unit) }} در روز
          </StatusBadge>
        </div>
        <GateChecklist
          v-if="item.task.catalogWbsCode && auth.can('projects.read')"
          :task-id="id"
          :locked="locked"
        />
      </template>
      <template v-else>
        <BaseInput v-model="name" label="عنوان فعالیت دستی" required />
        <div class="grid grid-cols-2 gap-3">
          <BaseSelect v-model="floorId" label="طبقه" :options="floorOptions" />
          <BaseSelect v-model="unitId" label="واحد" :options="unitOptions" />
        </div>
        <BaseSelect v-model="spaceId" label="فضا" :options="spaces" />
      </template>
      <div class="grid grid-cols-2 gap-3 text-xs">
        <div v-if="!task?.isMilestone">
          تعداد اکیپ (حداکثر {{ fa(limit) }})<BaseNumber
            v-model="crews"
            label="تعداد اکیپ"
            integer
            :disabled="!editable"
          />
        </div>
        <div>
          حداقل فاصله از شروع (روز)<BaseNumber
            v-model="offset"
            label="حداقل فاصله از شروع"
            integer
            :disabled="!editable"
          />
        </div>
      </div>
      <BaseToggle v-if="!manual && !task?.isMilestone" v-model="fixed" :disabled="!editable">تعیین دستی مدت فعالیت</BaseToggle>
      <div v-if="fixed" class="text-xs">
        مدت ثابت (روز کاری)<BaseNumber v-model="duration" label="مدت ثابت" integer :disabled="!editable" />
      </div>
      <p class="text-xs text-muted">
        روابط و ظرفیت کارگاه ممکن است شروع را عقب بیندازند. تأخیر منفی برای هم‌پوشانی مجاز است.
      </p>
      <DependencyEditor
        v-for="before in [true, false]"
        :key="String(before)"
        v-model="links"
        :id="id"
        :list="list"
        :before="before"
        :disabled="!editable"
      />
      <div class="sticky bottom-0 grid gap-2 border-t bg-card py-3">
        <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
        <p v-else-if="editable && !valid" class="text-xs text-danger">
          عنوان، مدت، ظرفیت اکیپ و روابط را بررسی کنید.
        </p>
        <p v-if="deleting">فعالیت دستی و روابط آن حذف شوند؟</p>
        <div class="flex flex-wrap gap-2">
          <template v-if="deleting">
            <BaseButton variant="danger" @click="emit('save', { kind: 'delete', id })">تأیید حذف</BaseButton>
            <BaseButton variant="ghost" @click="deleting = false">انصراف</BaseButton>
          </template>
          <template v-else>
            <BaseButton v-if="editable" type="submit" :disabled="!valid">{{
              task ? 'ذخیره در گانت' : 'درج در گانت'
            }}</BaseButton>
            <BaseButton variant="ghost" @click="emit('close')">{{
              editable ? 'انصراف' : 'بازگشت'
            }}</BaseButton>
            <BaseButton
              v-if="task && manual && !locked && auth.can('gantt.delete')"
              variant="danger"
              class="ms-auto"
              @click="deleting = true"
              ><Trash2 :size="14" />حذف فعالیت</BaseButton
            >
          </template>
        </div>
      </div>
    </form>
  </BaseDrawer>
</template>
