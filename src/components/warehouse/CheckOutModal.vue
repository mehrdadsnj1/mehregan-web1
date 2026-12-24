<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { WarehouseData } from '../../services/warehouse'
import { checkOut } from '../../services/adapters'
import { useSupplyAction } from '../../composables/useSupplyAction'
import { fa } from '../../utils/persian'
import BaseModal from '../ui/BaseModal.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'

const props = defineProps<{ data: WarehouseData; itemId: string }>()
const open = defineModel<boolean>({ required: true })
const { submit, error, pending } = useSupplyAction(open)
const itemId = ref(props.itemId),
  quantity = ref(0),
  recipient = ref(''),
  notes = ref(''),
  location = ref(''),
  taskId = ref('')
const item = computed(() => props.data.items.find((i) => i.id === itemId.value))
const over = computed(() => item.value && quantity.value > item.value.onHand)
const locations = computed(() =>
  [...new Map(props.data.checkoutTasks.map((t) => [JSON.stringify([t.floorId, t.unitId]), t.location]))].map(
    ([value, label]) => ({ value, label }),
  ),
)
const tasks = computed(() =>
  props.data.checkoutTasks.filter((t) => JSON.stringify([t.floorId, t.unitId]) === location.value),
)
watch(location, () => (taskId.value = ''))
function save() {
  const target = tasks.value.find((t) => t.value === taskId.value)
  if (!target) {
    error.value = 'طبقه، واحد و فعالیت را انتخاب کنید.'
    return
  }
  return submit(
    (actor) =>
      checkOut(actor, {
        itemId: itemId.value,
        quantity: quantity.value,
        recipient: recipient.value,
        notes: notes.value,
        unitId: target.unitId,
        floorId: target.floorId,
        taskId: target.value,
      }),
    'سند خروج و تخصیص به کارگاه ثبت شد.',
  )
}
</script>
<template>
  <BaseModal v-model="open" title="ثبت خروج از انبار به کارگاه">
    <form class="grid grid-cols-1 gap-4" @submit.prevent="save">
      <BaseSelect
        v-model="itemId"
        label="کالا"
        :options="[{ value: '', label: 'انتخاب کالا' }, ...data.choices.items]"
      />
      <div class="grid grid-cols-2 items-end gap-3">
        <div class="grid gap-1 text-xs text-muted">
          مقدار خروج<BaseNumber v-model="quantity" label="مقدار خروج" blank-zero />
        </div>
        <p v-if="item" class="rounded bg-canvas p-2 text-center">
          موجودی {{ fa(item.onHand) }} {{ item.unit }}
        </p>
      </div>
      <p v-if="over" role="alert" class="text-danger">مقدار خروج بیشتر از موجودی انبار است.</p>
      <BaseSelect
        v-model="location"
        label="طبقه و واحد"
        :options="[{ value: '', label: 'انتخاب محل اجرا' }, ...locations]"
      />
      <BaseSelect
        v-model="taskId"
        label="فعالیت برنامه‌ریزی‌شده یا مازاد"
        :disabled="!location"
        :options="[
          { value: '', label: 'انتخاب فعالیت' },
          ...tasks.map((t) => ({ value: t.value, label: t.activity })),
        ]"
      />
      <BaseInput v-model="recipient" label="تحویل‌گیرنده / پیمانکار" />
      <BaseInput v-model="notes" label="توضیحات" />
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
      <div class="flex gap-2">
        <BaseButton type="submit" :disabled="pending || over">ثبت خروج و تخصیص</BaseButton>
        <BaseButton variant="ghost" @click="open = false">انصراف</BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
