<script setup lang="ts">
import { computed } from 'vue'
import { Check, Trash2, RotateCcw } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseInput from '../ui/BaseInput.vue'
import ProductivityCard from './ProductivityCard.vue'
import DependencyCard from './DependencyCard.vue'
import ResourceRulesCard from './ResourceRulesCard.vue'
import type { MasterWbs } from '../../composables/useMasterWbs'
import type { useWbsEditor } from '../../composables/useWbsEditor'
import { spaceTypes, units, type SpaceType } from '../../types/wbs'
import { fa, latinDigits } from '../../utils/persian'
const props = defineProps<{ workspace: MasterWbs; editor: ReturnType<typeof useWbsEditor> }>()
const { draft, dirty, editable, creating, save, removing, refresh, guard } = props.editor
const { chapters, library, activities, inventory, busy, failure, access } = props.workspace
const item = computed(() => draft.value!.item)
const chapter = computed(() => chapters.value.find((c) => c.id === item.value.parentId))
const options = computed(() =>
  [...new Set([...units, item.value.unit])].map((value) => ({ value, label: value })),
)
function toggle(space: SpaceType) {
  const values = item.value.spaceTypes
  if (values.includes(space)) values.splice(values.indexOf(space), 1)
  else values.push(space)
}
</script>
<template>
  <div v-if="draft" class="grid min-w-0 grid-cols-1 gap-5">
    <BaseCard class="rounded-xl">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-xs text-muted">
          {{ chapter?.name }} ← <bdi dir="ltr">{{ fa(item.code) }}</bdi>
          <span v-if="dirty" class="ms-2 text-primary">• تغییرات ذخیره نشده</span>
        </p>
        <div class="flex items-center gap-2">
          <button
            v-if="dirty"
            :disabled="busy"
            aria-label="بازنشانی پیش‌نویس"
            class="p-1 text-muted"
            @click="guard(() => refresh())"
          >
            <RotateCcw :size="16" />
          </button>
          <button
            v-if="!creating"
            class="rounded-md border p-2 text-danger"
            aria-label="حذف فعالیت"
            :disabled="!access.delete || busy"
            @click="removing = item"
          >
            <Trash2 :size="16" />
          </button>
          <BaseButton :disabled="!editable || !dirty || busy" @click="save">ذخیره تغییرات</BaseButton>
        </div>
      </div>
      <fieldset
        :disabled="!editable || busy"
        class="my-3 grid min-w-0 grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_8rem]"
      >
        <BaseInput
          v-model="item.name"
          aria-label="عنوان فعالیت"
          class="min-w-0 text-lg font-bold disabled:border-transparent disabled:px-0"
        />
        <BaseSelect v-model="item.unit" :options="options" aria-label="واحد سنجش" class="bg-surface/50" />
        <template v-if="editable">
          <BaseInput v-model="item.specialty" label="تخصص" class="min-w-0" />
          <BaseInput
            :model-value="fa(item.code)"
            @update:model-value="(v) => (item.code = latinDigits(String(v ?? '')))"
            dir="ltr"
            label="کد WBS"
            class="min-w-0"
          />
        </template>
      </fieldset>
      <div class="flex flex-wrap items-center gap-2 border-t pt-3 text-xs">
        <span class="text-muted">فضاهای قابل اجرا</span>
        <button
          v-for="space in spaceTypes"
          :key="space"
          :disabled="!editable || busy"
          class="flex items-center gap-1 rounded-full border px-2.5 py-1 disabled:opacity-100"
          :class="item.spaceTypes.includes(space) ? 'bg-surface font-medium' : 'text-muted'"
          :aria-pressed="item.spaceTypes.includes(space)"
          @click="toggle(space)"
        >
          <Check v-if="item.spaceTypes.includes(space)" :size="13" />{{ space }}
        </button>
      </div>
      <p v-if="failure" role="alert" class="mt-3 text-danger">{{ failure }}</p>
    </BaseCard>
    <fieldset class="grid min-w-0 grid-cols-1 gap-5" :disabled="!editable || busy">
      <ProductivityCard :item="item" :editable="editable" />
      <DependencyCard
        v-model="draft.links"
        :item="item"
        :activities="activities"
        :all-links="library.links"
        :editable="editable"
      />
      <ResourceRulesCard :item="item" :inventory="inventory" :editable="editable" />
    </fieldset>
    <div v-if="dirty" class="flex items-center justify-end gap-3">
      <p v-if="failure" class="text-danger">{{ failure }}</p>
      <BaseButton :disabled="!editable || busy" @click="save">ذخیره فعالیت</BaseButton>
    </div>
  </div>
</template>
