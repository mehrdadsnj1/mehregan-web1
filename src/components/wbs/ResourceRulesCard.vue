<script setup lang="ts">
import { computed, ref } from 'vue'
import { BellRing, Plus, Trash2 } from 'lucide-vue-next'
import type { InventoryItem } from '../../types/warehouse'
import type { WbsActivity, MasterWbsResourceRule } from '../../types/wbs'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseModal from '../ui/BaseModal.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import WbsNumber from './WbsNumber.vue'
const props = defineProps<{ item: WbsActivity; inventory: InventoryItem[]; editable: boolean }>()
type Resource = Exclude<MasterWbsResourceRule, { kind: 'activity' }>
const groups = [
  { kind: 'labor', title: 'پیمانکار / نیروی انسانی', recipient: 'مدیر پروژه' },
  { kind: 'material', title: 'مصالح مصرفی', recipient: 'انباردار' },
  { kind: 'tool', title: 'ابزار و لوازم کارگاهی', recipient: 'انباردار' },
] as const
const rows = computed(() =>
  groups.map((group) => ({
    ...group,
    entries: props.item.prerequisites.flatMap((rule, index) => {
      if (rule.kind === 'activity' || rule.kind !== group.kind) return []
      const name =
        rule.kind === 'labor' ? rule.trade : props.inventory.find((i) => i.id === rule.itemId)?.name
      return [{ rule, index, name }]
    }),
  })),
)
const open = ref(false),
  editing = ref(-1),
  draft = ref<Resource>(),
  error = ref('')
const legacy = ref(false)
const choices = computed(() =>
  props.inventory.filter((i) => i.kind === draft.value?.kind).map((i) => ({ label: i.name, value: i.id })),
)
function changeStock(id: string) {
  const d = draft.value,
    found = props.inventory.find((i) => i.id === id)
  if (found && d && d.kind !== 'labor') {
    d.itemId = id
    d.quantity.unit = found.unit
    d.leadTimeDays = found.leadTimeDays
  }
}
function edit(kind: Resource['kind'], current?: Resource, index = -1) {
  legacy.value = current?.kind === 'material' && !current.perUnit
  editing.value = index
  error.value = ''
  if (current) draft.value = JSON.parse(JSON.stringify(current))
  else if (kind === 'labor') draft.value = { kind, trade: '', notify: 'projectManager', leadTimeDays: 15 }
  else {
    draft.value = {
      kind,
      itemId: '',
      quantity: { value: 1, unit: '' },
      notify: 'warehouseKeeper',
      leadTimeDays: 0,
      ...(kind === 'material' && { perUnit: true }),
    }
    changeStock(choices.value[0]?.value ?? '')
  }
  open.value = true
}
function changeBasis() {
  const d = draft.value
  const original = props.item.prerequisites[editing.value]
  if (d?.kind !== 'material' || original?.kind !== 'material') return
  if (d.perUnit) delete d.perUnit
  else d.perUnit = true
  d.quantity.value = d.perUnit ? NaN : original.quantity.value
}
function apply() {
  const d = draft.value
  if (!props.editable || !d) return
  if (!Number.isSafeInteger(d.leadTimeDays) || d.leadTimeDays < 0) {
    error.value = 'روز هشدار باید عدد صحیح نامنفی باشد.'
    return
  }
  if (
    d.kind === 'labor'
      ? !d.trade.trim()
      : !d.itemId || !Number.isFinite(d.quantity.value) || d.quantity.value <= 0
  ) {
    error.value = 'نام منبع و مقدار مثبت را وارد کنید.'
    return
  }
  if (editing.value < 0) props.item.prerequisites.push(d)
  else props.item.prerequisites[editing.value] = d
  open.value = false
}
</script>
<template>
  <BaseCard class="rounded-xl">
    <h3 class="mb-4 flex items-center gap-2 font-bold">
      <BellRing :size="18" class="text-primary" />پیش‌نیازهای منابع و زمان‌بندی هشدارها
    </h3>
    <div class="divide-y overflow-hidden rounded-xl border">
      <section v-for="group in rows" :key="group.kind" class="space-y-2 p-3 odd:bg-canvas/60">
        <header class="flex flex-wrap items-center gap-2 text-xs">
          <h4 class="rounded bg-surface px-2 py-1 font-bold">{{ group.title }}</h4>
          <span class="text-muted">هشدار به {{ group.recipient }}</span>
          <button
            class="ms-auto flex items-center gap-1 text-primary"
            :aria-label="'افزودن ' + group.title"
            @click="edit(group.kind)"
          >
            <Plus :size="15" />افزودن
          </button>
        </header>
        <div v-for="{ rule, index, name } in group.entries" :key="index" class="flex items-center gap-2">
          <button
            class="flex flex-1 flex-wrap items-center gap-2 rounded-md py-1 text-start text-xs enabled:hover:bg-surface disabled:opacity-100"
            :aria-label="'ویرایش ' + name"
            @click="edit(rule.kind, rule, index)"
          >
            <strong class="wrap-anywhere text-[13px]">{{ name }}</strong>
            <span v-if="rule.kind !== 'labor'" class="text-muted">
              {{ fa(rule.quantity.value) }} {{ rule.quantity.unit }}
              {{
                rule.kind === 'material' ? (rule.perUnit ? 'به ازای هر ' + item.unit : 'برای کل فعالیت') : ''
              }}
            </span>
            <span class="ms-auto rounded border bg-card px-2 py-1">{{ fa(rule.leadTimeDays) }} روز قبل</span>
          </button>
          <button
            v-if="editable"
            class="text-muted hover:text-danger"
            :aria-label="'حذف منبع ' + name"
            @click="item.prerequisites.splice(index, 1)"
          >
            <Trash2 :size="15" />
          </button>
        </div>
        <p v-if="!group.entries.length" class="text-xs text-muted">منبعی ثبت نشده است.</p>
      </section>
    </div>
    <BaseModal v-if="editable" v-model="open" :title="editing < 0 ? 'افزودن منبع' : 'ویرایش منبع'">
      <form v-if="draft" class="grid gap-4" @submit.prevent="apply">
        <BaseInput
          v-if="draft.kind === 'labor'"
          v-model="draft.trade"
          label="عنوان پیمانکار یا نیروی انسانی"
        />
        <template v-else>
          <BaseSelect
            :model-value="draft.itemId"
            label="کالا در انبار"
            :options="choices"
            @update:model-value="changeStock(String($event))"
          />
          <p v-if="!choices.length" class="text-danger">کالایی از این نوع در انبار تعریف نشده است.</p>
          <label v-if="draft.kind === 'material' && legacy" class="flex gap-2"
            ><input :checked="draft.perUnit" type="checkbox" @change="changeBasis" />ثبت مصرف به ازای هر
            {{ item.unit }}</label
          >
          <label class="text-xs text-muted">
            {{
              draft.kind === 'tool'
                ? 'تعداد ابزار'
                : draft.perUnit
                  ? 'مصرف به ازای هر ' + item.unit
                  : 'مصرف کل فعالیت'
            }}
            ({{ draft.quantity.unit }})
            <WbsNumber
              :key="String(draft.perUnit)"
              v-model="draft.quantity.value"
              label="مقدار منبع"
              class="mt-1"
            />
          </label>
        </template>
        <label class="text-xs text-muted"
          >هشدار چند روز قبل از شروع؟
          <WbsNumber v-model="draft.leadTimeDays" label="روز هشدار" integer class="mt-1" />
        </label>
        <p v-if="error" class="text-danger" role="alert">{{ error }}</p>
        <BaseButton type="submit">ثبت در پیش‌نویس</BaseButton>
      </form>
    </BaseModal>
  </BaseCard>
</template>
