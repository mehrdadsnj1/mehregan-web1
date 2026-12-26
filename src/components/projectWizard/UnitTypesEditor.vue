<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowDown, ArrowUp, Copy, Plus, Shapes, Trash2 } from 'lucide-vue-next'
import { newSpace, newUnit, spaceType, uid } from '../../engines/projectWizard'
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
import BaseModal from '../ui/BaseModal.vue'
import BaseSelect from '../ui/BaseSelect.vue'
const props = defineProps<{ wizard: Wizard }>()
const { draft, wbs, editable, applyMatrix } = props.wizard
const id = ref(draft.value.unitTypes[0]!.id)
const unit = computed(() => draft.value.unitTypes.find((t) => t.id === id.value)!)
const tabs = computed(() => draft.value.unitTypes.map((t) => ({ label: t.name || 'بدون نام', value: t.id })))
const kind = ref<string>('اتاق‌خواب')
const options = [...spaceTypes, 'سایر'].map((value) => ({ value, label: value }))
const copying = ref(false)
const source = ref(id.value)
function openCopy() {
  source.value = id.value
  copying.value = true
}
function order(spaces: UnitSpace[]) {
  return spaces.map((s, sortOrder) => ({ ...s, sortOrder }))
}
function move(index: number, step: number) {
  const spaces = [...unit.value.spaces]
  spaces.splice(index + step, 0, ...spaces.splice(index, 1))
  unit.value.spaces = order(spaces)
}
function duplicate(space: UnitSpace) {
  const spaces = unit.value.spaces
  const number = 1 + Math.max(...spaces.filter((s) => s.name === space.name).map((s) => s.number))
  spaces.push({ ...space, id: uid(), number, sortOrder: spaces.length, wbsItemIds: [...space.wbsItemIds] })
}
function add(type: UnitType['kind'] | 'copy') {
  const project = draft.value
  const name =
    type === 'common'
      ? 'مشاعات'
      : 'تیپ ' + String.fromCharCode(65 + project.unitTypes.filter((t) => t.kind === 'private').length)
  const next =
    type === 'copy'
      ? copyUnit(
          project,
          project.unitTypes.find((t) => t.id === source.value)!,
        )
      : newUnit(type, name, wbs.value)
  copying.value = false
  const base = next.name
  for (let i = 2; project.unitTypes.some((t) => t.name === next.name); i++) next.name = base + ' ' + fa(i)
  next.spaces = order(next.spaces)
  project.unitTypes.push(next)
  for (const g of project.floorGroups) g.unitsPerFloor.push({ unitTypeId: next.id, count: 0 })
  id.value = next.id
}
function remove() {
  const project = draft.value
  if (project.unitTypes.length <= 1) return
  const removed = id.value
  const unitTypes = project.unitTypes.filter((t) => t.id !== removed)
  const floorGroups = project.floorGroups.map((g) => ({
    ...g,
    unitsPerFloor: g.unitsPerFloor.filter((t) => t.unitTypeId !== removed),
    floors: g.floors.map((f) => ({ ...f, units: f.units.filter((u) => u.unitTypeId !== removed) })),
  }))
  const boq = project.boq.filter((l) => l.unitTypeId !== removed)
  if (applyMatrix({ ...project, unitTypes, floorGroups, boq }, 'این تیپ، واحدها و مقادیر متره آن حذف شوند؟'))
    id.value = unitTypes[0]!.id
}
function addSpace() {
  const type = kind.value === 'سایر' ? 'کل واحد' : (kind.value as SpaceType)
  const spaces = unit.value.spaces
  const number =
    1 + Math.max(0, ...spaces.filter((s) => spaceType(unit.value, s) === type).map((s) => s.number))
  const space = newSpace(type, number, wbs.value)
  if (kind.value === 'سایر') Object.assign(space, { name: '', number: 1, wbsItemIds: [] })
  spaces.push({ ...space, sortOrder: spaces.length })
}
function removeSpace(space: UnitSpace) {
  const project = draft.value
  const retained = project.boq.filter((l) => l.unitTypeId !== id.value || l.spaceId !== space.id)
  const spaces = order(unit.value.spaces.filter((s) => s.id !== space.id))
  const unitTypes = project.unitTypes.map((t) => (t.id === id.value ? { ...t, spaces } : t))
  applyMatrix(
    { ...project, unitTypes, boq: retained },
    retained.length !== project.boq.length ? 'فضا و مقادیر متره آن حذف شوند؟' : '',
  )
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
      <BaseButton variant="ghost" @click="openCopy"><Copy :size="15" />کپی از تیپ دیگر</BaseButton>
    </div>
    <BaseModal v-model="copying" title="کپی از تیپ دیگر">
      <BaseSelect v-model="source" label="تیپ مبدأ" :options="tabs" />
      <p class="my-3 text-xs leading-6 text-muted">
        فضاها، فعالیت‌های انتخابی و مقادیر پایه کپی می‌شوند. مقادیر اختصاصی واحدها منتقل نمی‌شوند.
      </p>
      <BaseButton :disabled="!editable" @click="add('copy')">ایجاد کپی</BaseButton>
    </BaseModal>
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
          v-for="(space, i) in unit.spaces"
          :key="space.id"
          class="grid min-w-0 gap-2 rounded-lg border bg-canvas p-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs text-muted">{{ space.type }} • {{ fa(space.number) }}</span>
            <div v-if="editable" class="flex items-center">
              <BaseButton
                variant="ghost"
                class="!p-1"
                :disabled="!i"
                :aria-label="'بالا بردن ' + space.name"
                @click="move(i, -1)"
                ><ArrowUp :size="15"
              /></BaseButton>
              <BaseButton
                variant="ghost"
                class="!p-1"
                :disabled="i + 1 === unit.spaces.length"
                :aria-label="'پایین بردن ' + space.name"
                @click="move(i, 1)"
                ><ArrowDown :size="15"
              /></BaseButton>
              <BaseButton
                variant="ghost"
                class="!p-1"
                :aria-label="'کپی فضای ' + space.name"
                @click="duplicate(space)"
                ><Copy :size="15"
              /></BaseButton>
              <BaseButton
                variant="ghost"
                class="!p-1 text-danger"
                :aria-label="'حذف فضای ' + space.name"
                @click="removeSpace(space)"
                ><Trash2 :size="14"
              /></BaseButton>
            </div>
          </div>
          <BaseInput
            v-model="space.name"
            placeholder="نام فضا"
            :aria-label="'نام فضا ' + space.type + ' ' + fa(space.number)"
          />
        </div>
      </div>
      <div v-if="editable" class="flex flex-wrap items-center gap-2">
        <BaseSelect v-model="kind" aria-label="نوع فضا" :options="options" />
        <BaseButton variant="outline" @click="addSpace"><Plus :size="16" />افزودن فضا</BaseButton>
        <BaseButton v-if="tabs.length > 1" variant="ghost" class="ms-auto text-danger" @click="remove"
          >حذف تیپ</BaseButton
        >
      </div>
    </fieldset>
  </BaseCard>
</template>
