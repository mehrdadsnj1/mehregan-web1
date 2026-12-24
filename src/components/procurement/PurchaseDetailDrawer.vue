<script setup lang="ts">
import { computed, ref, reactive, watch } from 'vue'
import { Check } from 'lucide-vue-next'
import { useSupplyAction } from '../../composables/useSupplyAction'
import { estimateCost, stages } from '../../engines/procurementRules'
import type { PurchaseRow, ProcurementData } from '../../services/procurement'
import { saveOrder, referPurchase, receivePurchase } from '../../services/adapters'
import type { CommercialDetails } from '../../types/warehouse'
import { fa } from '../../utils/persian'
import BaseDrawer from '../ui/BaseDrawer.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const props = defineProps<{ row: PurchaseRow; buyers: ProcurementData['buyers'] }>()
const open = defineModel<boolean>({ required: true })
const { submit, error, pending, auth } = useSupplyAction(open)
const p = props.row.request
watch(
  () => props.row.stage.value,
  () => {
    open.value = false
  },
)
const buyer = ref(props.buyers[0]?.value ?? '')
const details = reactive<CommercialDetails>({
  vendorName: props.row.vendor,
  invoiceRef: 'invoiceRef' in p ? (p.invoiceRef ?? '') : '',
  expectedDelivery: 'expectedDelivery' in p ? fa(p.expectedDelivery ?? '') : '',
  unitPriceRial: 'unitPriceRial' in p ? (p.unitPriceRial ?? 0) : 0,
  notes: p.notes ?? '',
})
const canRefer = computed(
  () => p.status === 'requested' && auth.role === 'projectManager' && auth.can('procurement.approve'),
)
const canBuy = computed(
  () => p.status === 'referred' && p.procurementUserId === auth.userId && auth.can('procurement.update'),
)
const canReceive = computed(
  () => p.status === 'sent' && auth.can('warehouse.read') && auth.can('warehouse.update'),
)
const total = computed(() => {
  if (!details.unitPriceRial) return '—'
  try {
    return estimateCost(p.items[0].quantity.value, details.unitPriceRial).toLocaleString('fa-IR') + ' ریال'
  } catch {
    return '—'
  }
})
const step = stages.findIndex((s) => s.value === p.status)
const actors = [
  props.row.requester,
  props.row.approver,
  props.row.buyer,
  props.row.receipts.map(fa).join('، '),
]
function order(dispatch: boolean) {
  return submit(
    (actor) => saveOrder(actor, p.id, details, dispatch, p.revision),
    dispatch ? 'ارسال به کارگاه ثبت شد.' : 'اطلاعات خرید ذخیره شد.',
  )
}
function refer() {
  return submit((actor) => referPurchase(actor, p.id, buyer.value, p.revision), 'درخواست به بازرگانی ارجاع شد.')
}
function receive() {
  return submit((actor) => receivePurchase(actor, p.id, '', p.revision), 'تحویل و ورود به انبار ثبت شد.')
}
</script>
<template>
  <BaseDrawer v-model="open" :title="'جزئیات درخواست ' + row.code">
    <div class="grid grid-cols-1 gap-4">
      <div class="space-y-2 rounded-lg bg-canvas p-4">
        <div class="flex items-start justify-between gap-2">
          <strong>{{ row.title }} · {{ row.quantity }}</strong
          ><StatusBadge v-if="row.risk" variant="danger">{{ row.risk }}</StatusBadge>
        </div>
        <p class="text-xs text-muted">
          {{ row.source }} · موعد نیاز <bdi dir="ltr">{{ fa(p.requiredBy ?? '—') }}</bdi> ·
          {{ p.priority === 'urgent' ? 'فوری' : 'عادی' }}
        </p>
        <p v-if="row.task" class="text-xs text-primary">{{ row.task }}</p>
      </div>
      <ol class="space-y-2 border-b pb-4">
        <li
          v-for="(s, i) in stages"
          :key="s.value"
          class="flex items-center gap-2 text-xs"
          :class="i <= step ? 'text-primary' : 'text-muted'"
        >
          <span
            class="grid size-6 shrink-0 place-items-center rounded-full"
            :class="i <= step ? 'bg-primary text-white' : 'bg-surface'"
          >
            <Check v-if="i < step || step === 3" :size="15" /><span v-else>{{ fa(i + 1) }}</span>
          </span>
          <span :class="i === step && 'font-bold'">{{ s.label }}</span>
          <bdi class="ms-auto">{{ actors[i] }}</bdi>
        </li>
      </ol>
      <p v-if="p.notes && !canBuy" class="wrap-anywhere text-sm text-muted">{{ fa(p.notes) }}</p>
      <template v-if="canRefer">
        <BaseSelect v-model="buyer" label="ارجاع به کارشناس بازرگانی" :options="buyers" />
        <p v-if="!buyers.length" class="text-danger">کارشناس بازرگانی به این پروژه تخصیص نیافته است.</p>
        <BaseButton :disabled="pending || !buyer" @click="refer">تأیید و ارجاع به بازرگانی</BaseButton>
      </template>
      <template v-if="canBuy">
        <BaseInput v-model="details.vendorName" label="تأمین‌کننده / فروشنده" />
        <BaseInput v-model="details.invoiceRef" label="شماره فاکتور یا رهگیری" />
        <div class="grid grid-cols-2 gap-3">
          <div class="grid gap-1">
            قیمت واحد (ریال)<BaseNumber
              v-model="details.unitPriceRial"
              label="قیمت واحد (ریال)"
              integer
              blank-zero
            />
          </div>
          <BaseInput
            v-model="details.expectedDelivery"
            label="تحویل پیش‌بینی‌شده"
            dir="ltr"
            placeholder="۱۴۰۵/۰۱/۲۶"
            @blur="details.expectedDelivery = fa(details.expectedDelivery)"
          />
        </div>
        <p class="text-primary">هزینه برآوردی · {{ total }}</p>
        <BaseInput v-model="details.notes" label="توضیحات" />
        <div class="flex flex-wrap gap-2">
          <BaseButton :disabled="pending" @click="order(true)">ثبت خرید و ارسال به کارگاه</BaseButton>
          <BaseButton variant="outline" :disabled="pending" @click="order(false)">ذخیره</BaseButton>
        </div>
      </template>
      <div v-else-if="p.status !== 'requested' && row.vendor" class="space-y-2 text-sm">
        <p>تأمین‌کننده · {{ row.vendor }}</p>
        <p class="wrap-anywhere">
          فاکتور / رهگیری ·
          <bdi>{{ fa(p.invoiceRef || ('proformaInvoiceUrl' in p && p.proformaInvoiceUrl) || '—') }}</bdi>
        </p>
        <p>
          تاریخ تحویل مورد انتظار · <bdi dir="ltr">{{ fa(p.expectedDelivery ?? '—') }}</bdi>
        </p>
        <p>قیمت واحد (ریال) · {{ p.unitPriceRial?.toLocaleString('fa-IR') || '—' }}</p>
        <p>هزینه برآوردی · {{ total }}</p>
      </div>
      <BaseButton v-if="canReceive" :disabled="pending" @click="receive">ثبت تحویل به انبار</BaseButton>
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
    </div>
  </BaseDrawer>
</template>
