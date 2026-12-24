<script setup lang="ts">
import { ref, computed } from 'vue'
import type { WarehouseData } from '../../services/warehouse'
import { checkIn, receivePurchase } from '../../services/adapters'
import { useSupplyAction } from '../../composables/useSupplyAction'
import { fa } from '../../utils/persian'
import BaseModal from '../ui/BaseModal.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import EmptyState from '../ui/EmptyState.vue'

const props = defineProps<{ data: WarehouseData; itemId: string }>()
const open = defineModel<boolean>({ required: true })
const { submit, error, pending, auth } = useSupplyAction(open)
const mode = ref('independent')
const item = ref(props.itemId),
  quantity = ref(0),
  notes = ref(''),
  request = ref('')
const selected = computed(() => props.data.sent.find((p) => p.value === request.value))
const modes = [
  { value: 'independent', label: 'ورود مستقل به انبار' },
  { value: 'purchase', label: 'تحویل از درخواست خرید در راه' },
]
function save() {
  if (mode.value === 'purchase')
    return submit(
      (actor) => receivePurchase(actor, request.value, notes.value, selected.value?.revision),
      'تحویل و ورود به انبار ثبت شد.',
    )
  return submit(
    (actor) => checkIn(actor, { itemId: item.value, quantity: quantity.value, notes: notes.value }),
    'سند ورود ثبت شد.',
  )
}
</script>
<template>
  <BaseModal v-model="open" title="ثبت ورود به انبار">
    <form class="grid grid-cols-1 gap-4" @submit.prevent="save">
      <BaseTabs
        v-if="auth.can('procurement.read')"
        v-model="mode"
        class="text-xs sm:text-sm"
        :tabs="modes"
        @update:model-value="error = ''"
      />
      <template v-if="mode === 'independent'">
        <BaseSelect
          v-model="item"
          label="کالا"
          :options="[{ value: '', label: 'انتخاب کالا' }, ...data.choices.items]"
        />
        <div class="grid gap-1 text-xs text-muted">
          مقدار ورود<BaseNumber v-model="quantity" label="مقدار ورود" blank-zero />
        </div>
      </template>
      <template v-else-if="data.sent.length">
        <BaseSelect
          v-model="request"
          label="درخواست در راه"
          :options="[
            { value: '', label: 'انتخاب درخواست' },
            ...data.sent.map((p) => ({ value: p.value, label: fa(p.label) })),
          ]"
        />
        <div v-if="selected" class="space-y-2 rounded-lg bg-canvas p-4">
          <p class="text-xs text-muted">تأمین‌کننده · {{ selected.vendor }}</p>
          <p v-for="line in selected.lines" :key="line.itemId" class="flex justify-between">
            <strong>{{ line.name }}</strong>{{ fa(line.quantity.value) }} {{ line.quantity.unit }}
          </p>
          <p class="text-xs text-primary">با تأیید تحویل، کل محموله به موجودی اضافه و درخواست بسته می‌شود.</p>
        </div>
      </template>
      <EmptyState v-else title="محموله‌ای در راه نیست." />
      <BaseInput
        v-if="mode === 'independent' || data.sent.length"
        v-model="notes"
        label="توضیحات"
        placeholder="شماره بارنامه یا توضیحات تحویل"
      />
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
      <div class="flex gap-2">
        <BaseButton type="submit" :disabled="pending || (mode === 'purchase' && !selected)">{{
          mode === 'purchase' ? 'ثبت تحویل به انبار' : 'ثبت ورود'
        }}</BaseButton>
        <BaseButton variant="ghost" @click="open = false">انصراف</BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
