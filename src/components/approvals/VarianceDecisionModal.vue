<script setup lang="ts">
import { computed, ref } from 'vue'
import type { VarianceRow, ReviewWorkspace } from '../../services/approvals'
import { resolveVariance } from '../../services/adapters'
import { useSupplyAction } from '../../composables/useSupplyAction'
import { decisionLabels, type VarianceDecision } from '../../types/warehouse'
import { faNumber, jalaliTime, fa } from '../../utils/persian'
import BaseModal from '../ui/BaseModal.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseInput from '../ui/BaseInput.vue'
const props = defineProps<{ row: VarianceRow; mayResolve: boolean; people: ReviewWorkspace['people'] }>()
const open = defineModel<boolean>({ required: true })
const { submit, pending, error } = useSupplyAction(open)
const decision = ref<VarianceDecision['decision']>('allowedWaste'),
  explanation = ref('')
const options = computed(() =>
  Object.entries(decisionLabels)
    .filter(([value]) => value !== 'deductFromStatement' || props.row.contractorId !== 'site')
    .map(([value, label]) => ({ value, label })),
)
function save() {
  const { id, version } = props.row
  return submit(
    (actor) =>
      resolveVariance(actor, { id, version, decision: decision.value, explanation: explanation.value }),
    'تصمیم مدیر پروژه ثبت شد.',
  )
}
</script>
<template>
  <BaseModal v-model="open" title="بررسی مغایرت و تصمیم مدیر پروژه">
    <div class="grid gap-4 wrap-anywhere">
      <div class="grid gap-2">
        <b>{{ row.material }} · {{ row.activity }}</b>
        <p>{{ row.place }} · {{ row.contractor }}</p>
        <p class="text-xs text-muted">
          از <bdi dir="ltr">{{ fa(row.from) }}</bdi> تا <bdi dir="ltr">{{ fa(row.to) }}</bdi> · {{ row.unit }}
        </p>
      </div>
      <div class="grid grid-cols-3 gap-2 rounded-lg border bg-canvas p-3 text-xs">
        <span
          >خروج انبار<b class="mt-2 block text-base">{{ faNumber(row.issued) }}</b></span
        >
        <span
          >مصرف کارگاه<b class="mt-2 block text-base">{{ faNumber(row.reported) }}</b></span
        >
        <span
          >اختلاف<b class="mt-2 block text-base">{{ faNumber(row.variance) }}</b>
          <span v-if="row.variancePercent !== null">{{ faNumber(row.variancePercent) }}٪</span>
        </span>
      </div>
      <div v-for="entry in row.history" :key="entry.id" class="grid gap-2 rounded-lg border p-3 text-xs">
        <b class="text-primary">{{ decisionLabels[entry.decision] }}</b>
        <p>{{ entry.explanation }}</p>
        <span
          >اختلاف {{ faNumber(entry.variance) }} {{ entry.unit }} ·
          {{ people.find((p) => p.value === entry.approval.userId)?.label ?? entry.approval.userId }}</span
        >
        <time class="text-muted">{{ jalaliTime(entry.approval.signedAt) }}</time>
      </div>
      <form v-if="row.requiresPmDecision && mayResolve" class="grid gap-4" @submit.prevent="save">
        <BaseSelect v-model="decision" label="تصمیم مدیر پروژه" :options="options" />
        <BaseInput
          v-model="explanation"
          label="توضیح تصمیم (الزامی)"
          required
          placeholder="دلیل تصمیم را به فارسی بنویسید"
        />
        <p v-if="decision !== 'allowedWaste'" class="text-xs leading-6 text-muted">
          دستور برای پیگیری ثبت می‌شود. تغییر موجودی یا مبلغ صورت‌وضعیت در مرحله اجرای دستور انجام می‌شود.
        </p>
        <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
        <BaseButton type="submit" :disabled="pending">ثبت تصمیم مدیر پروژه</BaseButton>
      </form>
    </div>
  </BaseModal>
</template>
