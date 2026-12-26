<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RotateCcw } from 'lucide-vue-next'
import type { Project } from '../../types/project'
import type { MasterWbsItem } from '../../types/wbs'
import { executionKey, expandBoq, updateOverrides, type ExpandedBoqLine } from '../../engines/boqExpansion'
import { totals } from '../../engines/boq'
import { fa, searchKey } from '../../utils/persian'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'

const props = defineProps<{ project: Project; wbs: MasterWbsItem[]; editable: boolean }>()
const names = computed(() => new Map(props.wbs.map((w) => [w.id, w.name])))
const rows = computed(() => expandBoq(props.project))
const sums = computed(() => totals(props.project))
const floor = ref(''),
  query = ref(''),
  page = ref(0)
const floors = computed(() => [
  { label: 'همه طبقات', value: '' },
  ...props.project.floorGroups.flatMap((g) =>
    g.floors.map((f) => ({ value: f.id, label: f.label ?? fa(f.number) })),
  ),
])
const label = (row: ExpandedBoqLine) =>
  [row.floorLabel, row.unitLabel, row.spaceName, names.value.get(row.wbsItemId)].join(' · ')
const filtered = computed(() =>
  rows.value.filter(
    (r) =>
      (!floor.value || floor.value === r.floorId) && searchKey(label(r)).includes(searchKey(query.value)),
  ),
)
const limit = 30
const visible = computed(() => filtered.value.slice(page.value * limit, (page.value + 1) * limit))
watch([floor, query], () => {
  page.value = 0
})
function edit(targets: ExpandedBoqLine[], value?: number) {
  if (!props.editable) return
  props.project.boqOverrides = updateOverrides(props.project.boqOverrides ?? [], targets, value)
}
function onFloor(row: ExpandedBoqLine) {
  const targets = rows.value.filter(
    (r) =>
      r.floorId === row.floorId &&
      r.unitTypeId === row.unitTypeId &&
      r.spaceId === row.spaceId &&
      r.wbsItemId === row.wbsItemId,
  )
  if (
    window.confirm('این مقدار برای ' + fa(targets.length) + ' واحد هم‌تیپ در ' + row.floorLabel + ' ثبت شود؟')
  )
    edit(targets, row.quantity.value)
}
</script>
<template>
  <div class="grid min-w-0 grid-cols-1 gap-3 text-sm tabular-nums">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <strong
        >{{ fa(filtered.length) }} ردیف اجرایی · {{ fa(project.boqOverrides?.length ?? 0) }} مقدار
        اختصاصی</strong
      >
      <div class="flex flex-wrap items-center gap-2">
        <BaseSelect v-model="floor" aria-label="فیلتر طبقه" :options="floors" />
        <BaseInput v-model="query" aria-label="جستجوی ردیف اجرایی" placeholder="واحد، فضا یا فعالیت" />
      </div>
    </div>
    <p v-if="editable" class="text-xs leading-6 text-muted">
      صفر، فعالیت را از برنامه این واحد حذف می‌کند. بازنشانی، مقدار پایه را برمی‌گرداند. «هم‌تیپ‌های طبقه» فقط
      همین فضا و فعالیت را تغییر می‌دهد.
    </p>
    <div class="max-h-[45vh] overflow-auto rounded-lg border">
      <div
        class="sticky top-0 z-10 hidden grid-cols-[2fr_1.5fr_1fr_1fr_1fr_1.4fr] items-center gap-3 bg-surface p-3 text-xs md:grid"
      >
        <span>طبقه / واحد / فضا</span><span>فعالیت</span><span>پایه</span><span>مقدار اجرا</span
        ><span>جمع فعالیت</span><span>اعمال تغییر</span>
      </div>
      <div
        v-for="row in visible"
        :key="executionKey(row)"
        class="grid grid-cols-2 items-center gap-3 border-b p-3 text-xs last:border-0 md:grid-cols-[2fr_1.5fr_1fr_1fr_1fr_1.4fr]"
        :class="row.overridden ? 'bg-accent/10' : ''"
      >
        <div class="col-span-2 md:col-span-1">
          <b class="block text-primary">{{ row.floorLabel }} · {{ row.unitLabel }}</b>
          <span class="mt-1 block">{{ row.spaceName }}</span>
        </div>
        <span class="col-span-2 font-bold md:col-span-1">{{ names.get(row.wbsItemId) }}</span>
        <span><span class="md:hidden">پایه ‌</span>{{ fa(row.templateValue) }} {{ row.quantity.unit }}</span>
        <div class="min-w-0">
          <BaseNumber
            :label="'مقدار اجرا ' + label(row)"
            :model-value="row.quantity.value"
            :disabled="!editable"
            @update:model-value="edit([row], $event)"
          />
          <span v-if="row.overridden" class="mt-1 block text-center text-primary">اختصاصی</span>
        </div>
        <span
          ><span class="md:hidden">جمع فعالیت ‌</span>{{ fa(sums.get(row.wbsItemId)?.toNumber() ?? 0) }}</span
        >
        <div v-if="editable" class="grid justify-items-start">
          <BaseButton v-if="row.overridden" variant="ghost" class="!px-0 !text-xs" @click="edit([row])">
            <RotateCcw :size="14" />بازنشانی
          </BaseButton>
          <BaseButton
            variant="ghost"
            class="!px-0 !text-xs !text-primary"
            :disabled="!Number.isFinite(row.quantity.value)"
            @click="onFloor(row)"
          >
            هم‌تیپ‌های طبقه
          </BaseButton>
        </div>
      </div>
      <p v-if="!visible.length" class="p-4 text-muted">ردیف اجرایی برای این انتخاب وجود ندارد.</p>
    </div>
    <div v-if="filtered.length > limit" class="flex items-center justify-center gap-3">
      <BaseButton variant="outline" :disabled="!page" @click="page--">قبلی</BaseButton>
      <span>{{ fa(page + 1) }} از {{ fa(Math.ceil(filtered.length / limit)) }}</span>
      <BaseButton variant="outline" :disabled="(page + 1) * limit >= filtered.length" @click="page++"
        >بعدی</BaseButton
      >
    </div>
  </div>
</template>
