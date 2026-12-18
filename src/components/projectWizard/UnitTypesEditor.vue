<script setup lang="ts">
import { computed, ref } from 'vue'
import { Copy, Plus, Shapes, Trash2 } from 'lucide-vue-next'
import { newSpace, newUnit, spaceType } from '../../engines/projectWizard'
import { copyUnit } from '../../engines/boq'
import type { UnitType, UnitSpace } from '../../types/project'
import { spaceTypes, type SpaceType } from '../../types/wbs'
import type { Wizard } from '../../composables/useProjectWizard'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import BaseSelect from '../ui/BaseSelect.vue'
const props = defineProps<{ wizard: Wizard }>()
const { draft, wbs, editable } = props.wizard
const id = ref(draft.value.unitTypes[0]!.id)
const unit = computed(() => draft.value.unitTypes.find((t) => t.id === id.value)!)
const tabs = computed(() => draft.value.unitTypes.map((t) => ({ label: t.name || 'بدون نام', value: t.id })))
const kind = ref<string>('اتاق‌خواب')
const options = spaceTypes.map((value) => ({ value, label: value }))
function add(type: UnitType['kind'] | 'copy') {
  const project = draft.value
  const name =
    type === 'common'
      ? 'مشاعات'
      : 'تیپ ' + String.fromCharCode(65 + project.unitTypes.filter((t) => t.kind === 'private').length)
  const next = type === 'copy' ? copyUnit(project, unit.value) : newUnit(type, name, wbs.value)
  project.unitTypes.push(next)
  for (const g of project.floorGroups) g.unitsPerFloor.push({ unitTypeId: next.id, count: 0 })
  id.value = next.id
}
function remove() {
  const project = draft.value
  if (
    project.unitTypes.length <= 1 ||
    !window.confirm('این تیپ، واحدهای آن در طبقات و مقادیر متره حذف شوند؟')
  )
    return
  const removed = id.value
  for (const g of project.floorGroups) {
    g.unitsPerFloor = g.unitsPerFloor.filter((t) => t.unitTypeId !== removed)
    for (const f of g.floors) f.units = f.units.filter((u) => u.unitTypeId !== removed)
  }
  project.boq = project.boq.filter((l) => l.unitTypeId !== removed)
  project.unitTypes = project.unitTypes.filter((t) => t.id !== removed)
  id.value = project.unitTypes[0]!.id
}
function addSpace() {
  const type = unit.value.kind === 'common' ? 'مشاعات' : (kind.value as SpaceType)
  const spaces = unit.value.spaces
  const number =
    1 + Math.max(0, ...spaces.filter((s) => spaceType(unit.value, s) === type).map((s) => s.number))
  spaces.push(newSpace(type, number, wbs.value))
}
function removeSpace(space: UnitSpace) {
  const project = draft.value
  const retained = project.boq.filter((l) => l.unitTypeId !== id.value || l.spaceId !== space.id)
  if (retained.length !== project.boq.length && !window.confirm('فضا و مقادیر متره آن حذف شوند؟')) return
  project.boq = retained
  unit.value.spaces = unit.value.spaces.filter((s) => s.id !== space.id)
}
</script>
<template>
  <BaseCard>
    <template #header
      ><span class="flex items-center gap-2"
        ><Shapes :size="18" class="text-primary" />تیپ واحدها و فضاها</span
      ></template
    >
    <template #actions
      ><span class="text-xs font-normal text-muted">{{ fa(tabs.length) }} تیپ</span></template
    >
    <BaseTabs v-model="id" :tabs="tabs" />
    <div v-if="editable" class="mt-4 flex flex-wrap gap-2">
      <BaseButton variant="outline" @click="add('private')"><Plus :size="15" />تیپ جدید</BaseButton>
      <BaseButton variant="outline" @click="add('common')">افزودن مشاعات</BaseButton>
      <BaseButton variant="ghost" @click="add('copy')"><Copy :size="15" />کپی از {{ unit.name }}</BaseButton>
    </div>
    <fieldset :key="id" :disabled="!editable" class="mt-4 grid min-w-0 gap-4">
      <div class="grid grid-cols-2 items-end gap-3">
        <BaseInput v-model="unit.name" label="نام تیپ" />
        <div class="grid gap-1">
          <span>مساحت (مترمربع)</span><BaseNumber v-model="unit.area" label="مساحت تیپ" blank-zero />
        </div>
      </div>
      <h3 class="border-t pt-4 font-bold">تعریف و شماره‌گذاری فضاهای این تیپ</h3>
      <div class="grid gap-3 sm:grid-cols-2">
        <div
          v-for="space in unit.spaces"
          :key="space.id"
          class="grid min-w-0 gap-2 rounded-lg border bg-canvas p-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs text-muted">{{ space.type }} • {{ fa(space.number) }}</span>
            <BaseButton
              v-if="editable"
              variant="ghost"
              class="!p-1 text-danger"
              :aria-label="'حذف فضای ' + space.name"
              @click="removeSpace(space)"
              ><Trash2 :size="14"
            /></BaseButton>
          </div>
          <BaseInput v-model="space.name" :aria-label="'نام فضا ' + space.type + ' ' + fa(space.number)" />
        </div>
      </div>
      <div v-if="editable" class="flex flex-wrap items-center gap-2">
        <BaseSelect v-if="unit.kind !== 'common'" v-model="kind" aria-label="نوع فضا" :options="options" />
        <BaseButton variant="outline" @click="addSpace"><Plus :size="16" />افزودن فضا</BaseButton>
        <BaseButton v-if="tabs.length > 1" variant="ghost" class="ms-auto text-danger" @click="remove"
          >حذف تیپ</BaseButton
        >
      </div>
    </fieldset>
  </BaseCard>
</template>
