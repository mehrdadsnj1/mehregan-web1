<script setup lang="ts">
import { reactive } from 'vue'
import { useSupplyAction } from '../../composables/useSupplyAction'
import { createPurchase } from '../../services/procurement'
import type { SupplyChoices } from '../../services/supply'
import type { StockAlert } from '../../services/warehouse'
import type { PurchaseDraft } from '../../types/warehouse'
import { sourceLabels } from '../../engines/procurementRules'
import { fa } from '../../utils/persian'
import BaseModal from '../ui/BaseModal.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{ choices: SupplyChoices; alert?: StockAlert | undefined }>()
const open = defineModel<boolean>({ required: true })
const { submit, error, pending } = useSupplyAction(open)
const a = props.alert
const draft = reactive<PurchaseDraft>({
  itemId: a?.itemId ?? '',
  quantity: a?.missing ?? 0,
  source: a?.source ?? 'manual',
  requiredBy: fa(a?.neededBy ?? props.choices.today),
  priority: a && (a.item.onHand === 0 || (a.source === 'schedule' && a.days < 3)) ? 'urgent' : 'normal',
  taskId: a?.taskId ?? '',
  notes: '',
})
const priority = [
  { value: 'normal', label: 'عادی' },
  { value: 'urgent', label: 'فوری' },
]
function save() {
  return submit((actor) => createPurchase(actor, draft), 'درخواست خرید برای تأیید مدیر پروژه ثبت شد.')
}
</script>
<template>
  <BaseModal v-model="open" title="ثبت درخواست خرید">
    <form class="grid min-w-0 grid-cols-1 gap-4" @submit.prevent="save">
      <div class="flex flex-wrap gap-2">
        <StatusBadge variant="gold">{{ sourceLabels[draft.source] }}</StatusBadge>
        <StatusBadge v-for="p in alert?.active" :key="p.code" variant="warning"
          >درخواست باز <bdi dir="ltr">{{ fa(p.code) }}</bdi> · {{ p.status }}</StatusBadge
        >
      </div>
      <BaseSelect
        v-model="draft.itemId"
        label="کالا"
        :disabled="!!alert"
        :options="[{ value: '', label: 'انتخاب کالا' }, ...choices.items]"
      />
      <div class="grid grid-cols-2 gap-3">
        <div class="grid gap-1 text-xs text-muted">
          مقدار درخواست<BaseNumber v-model="draft.quantity" label="مقدار درخواست" blank-zero />
        </div>
        <BaseSelect v-model="draft.priority" label="اولویت" :options="priority" />
      </div>
      <BaseInput
        v-model="draft.requiredBy"
        label="موعد نیاز (شمسی)"
        dir="ltr"
        placeholder="۱۴۰۵/۰۱/۲۶"
        @blur="draft.requiredBy = fa(draft.requiredBy)"
      />
      <BaseSelect
        v-model="draft.taskId"
        label="فعالیت مرتبط"
        class="min-w-0 truncate"
        :disabled="draft.source === 'schedule'"
        :options="[{ value: '', label: 'بدون فعالیت مرتبط' }, ...choices.tasks]"
      />
      <BaseInput v-model="draft.notes" label="توضیحات" />
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
      <div class="flex gap-2">
        <BaseButton type="submit" :disabled="pending">ثبت و ارسال به مدیر پروژه</BaseButton>
        <BaseButton variant="ghost" @click="open = false">انصراف</BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
