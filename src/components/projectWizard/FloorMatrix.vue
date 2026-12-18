<script setup lang="ts">
import { Layers3, Plus, Trash2, Split } from 'lucide-vue-next'
import type { Wizard } from '../../composables/useProjectWizard'
import type { FloorGroup } from '../../types/project'
import { addFloor, uid } from '../../engines/projectWizard'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
const props = defineProps<{ wizard: Wizard }>()
const { draft, editable, changeCount } = props.wizard
function remove(group: FloorGroup, i: number) {
  if (!window.confirm('این طبقه و واحدهای آن از پیش‌نویس حذف شوند؟')) return
  group.floors.splice(i, 1)
  if (!group.floors.length) draft.value.floorGroups = draft.value.floorGroups.filter((g) => g.id !== group.id)
}
function split(group: FloorGroup, index: number) {
  draft.value.floorGroups.splice(
    index,
    1,
    ...group.floors.map((floor, i) => ({
      ...group,
      id: i ? uid() : group.id,
      unitsPerFloor: group.unitsPerFloor.map((t) => ({ ...t })),
      floors: [floor],
    })),
  )
}
</script>
<template>
  <BaseCard>
    <template #header
      ><span class="flex items-center gap-2"
        ><Layers3 :size="18" class="text-primary" />ماتریس طبقات و ترکیب تیپ‌ها</span
      ></template
    >
    <p class="mb-4 text-xs leading-6 text-muted">
      تعداد هر تیپ در یک طبقه را وارد کنید. طبقات همسان، ترکیب مشترک دارند.
    </p>
    <div class="grid gap-3">
      <fieldset
        v-for="(g, index) in draft.floorGroups"
        :key="g.id"
        :disabled="!editable"
        class="grid min-w-0 gap-3 rounded-lg border bg-canvas p-3"
      >
        <div class="flex items-center justify-between">
          <strong class="text-xs text-primary"
            >گروه {{ fa(index + 1) }} • {{ fa(g.floors.length) }} طبقه</strong
          >
          <BaseButton
            v-if="g.floors.length > 1 && editable"
            variant="ghost"
            class="!p-1 !text-xs"
            @click="split(g, index)"
          >
            <Split :size="14" />تفکیک طبقات</BaseButton
          >
        </div>
        <div
          v-for="(floor, i) in g.floors"
          :key="floor.id"
          class="grid grid-cols-[1fr_auto] items-center gap-1"
        >
          <BaseInput
            v-model="floor.label"
            :aria-label="'نام طبقه ' + fa(floor.number)"
            placeholder="همکف، طبقه ۱، بام"
          />
          <BaseButton v-if="editable" variant="ghost" :aria-label="'حذف ' + floor.label" @click="remove(g, i)"
            ><Trash2 :size="15"
          /></BaseButton>
        </div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div v-for="(t, i) in draft.unitTypes" :key="t.id" class="grid gap-1">
            <span class="truncate text-xs">{{ t.name }}</span>
            <BaseNumber
              :model-value="g.unitsPerFloor[i]!.count"
              integer
              :label="'تعداد ' + t.name + ' در گروه ' + fa(index + 1)"
              @update:model-value="changeCount(g, t, $event)"
            />
          </div>
        </div>
        <BaseButton
          v-if="editable"
          variant="ghost"
          class="justify-self-start !px-0 !py-1 !text-xs !text-primary"
          @click="addFloor(draft, g)"
        >
          <Plus :size="14" />افزودن طبقه همسان</BaseButton
        >
      </fieldset>
      <BaseButton v-if="editable" variant="outline" class="border-dashed" @click="addFloor(draft)">
        <Plus :size="16" />افزودن طبقه / گروه جدید</BaseButton
      >
    </div>
  </BaseCard>
</template>
