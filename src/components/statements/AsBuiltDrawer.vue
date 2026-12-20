<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Decimal } from 'decimal.js'
import { CheckCircle2, Lock } from 'lucide-vue-next'
import type { AsBuiltInput, StatementRow } from '../../services/statements'
import type { JalaliDate } from '../../types/project'
import { fa, faNumber, faRial, jalaliTime } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseDrawer from '../ui/BaseDrawer.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{
  row: StatementRow | null
  today: JalaliDate
  canEdit: boolean
  pending: boolean
}>()

const emit = defineEmits<{ save: [input: AsBuiltInput] }>()

const volumeValue = ref(0)
const measuredDate = ref<JalaliDate>('1405/1/26')
const sheetNumber = ref('')
const drawingUrl = ref('')
const remarks = ref('')

watch(
  () => props.row,
  (row) => {
    if (!row) return
    const s = row.statement
    volumeValue.value = s.status !== 'virtual' ? s.actual.volume.value : s.virtual.volume.value
    measuredDate.value = (s.status !== 'virtual' && s.actual.measuredDate) || props.today
    sheetNumber.value = (s.status !== 'virtual' && s.actual.sheetNumber) || ''
    drawingUrl.value = (s.status !== 'virtual' && s.actual.asBuiltDrawingUrl) || ''
    remarks.value = (s.status !== 'virtual' && s.actual.remarks) || ''
  },
  { immediate: true },
)

const editable = computed(() => props.canEdit && props.row?.statement.status !== 'finalApproved')

const preview = computed(() => {
  if (!props.row || !Number.isFinite(volumeValue.value) || volumeValue.value < 0) return null
  const v = props.row.statement.virtual
  const rate = props.row.statement.unitPriceRial ?? null
  const diff = new Decimal(volumeValue.value).minus(v.volume.value)
  const pct = v.volume.value === 0 ? null : diff.times(100).div(v.volume.value).toNumber()
  const actualRial =
    rate === null ? null : new Decimal(volumeValue.value).times(rate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
  const deltaRial = actualRial === null || v.amountRial === null ? null : actualRial - v.amountRial
  return { diff: diff.toNumber(), pct, actualRial, deltaRial }
})

function submit() {
  if (!props.row || !editable.value) return
  emit('save', {
    statementId: props.row.statement.id,
    revision: props.row.statement.revision ?? 0,
    volumeValue: volumeValue.value,
    measuredDate: measuredDate.value,
    sheetNumber: sheetNumber.value,
    asBuiltDrawingUrl: drawingUrl.value,
    remarks: remarks.value,
  })
}
</script>
<template>
  <BaseDrawer v-model="open" :title="editable ? 'ثبت برداشت واقعی (As-Built)' : 'جزئیات و زنجیره امضاهای صورت‌وضعیت'">
    <div v-if="row" class="grid gap-4">
      <div class="rounded-lg border bg-surface/60 p-3 text-xs grid gap-1">
        <div class="flex items-center justify-between gap-2">
          <strong class="text-sm text-ink">{{ row.activityName }}</strong>
          <StatusBadge v-if="row.statement.status === 'finalApproved'" variant="success">
            <Lock :size="12" /> قفل‌شده
          </StatusBadge>
        </div>
        <span class="text-muted">{{ row.placeLabel }} · {{ row.contractorName }} ({{ row.specialty }})</span>
        <div class="mt-1 flex flex-wrap justify-between gap-2 border-t pt-2 tabular-nums">
          <span>حجم مجازی: <strong>{{ faNumber(row.statement.virtual.volume.value) }} {{ row.statement.virtual.volume.unit }}</strong></span>
          <span>مبلغ مجازی: <strong>{{ faRial(row.statement.virtual.amountRial) }}</strong></span>
        </div>
      </div>

      <form v-if="editable" class="grid gap-3" @submit.prevent="submit">
        <div class="grid gap-1">
          <span class="text-xs text-muted">مقدار برداشت واقعی ({{ row.statement.virtual.volume.unit }})</span>
          <BaseNumber v-model="volumeValue" label="مقدار برداشت واقعی" />
        </div>
        <BaseInput v-model="measuredDate" label="تاریخ برداشت (شمسی)" placeholder="1405/1/26" dir="ltr" />
        <BaseInput v-model="sheetNumber" label="شماره برگه برداشت / صورت‌جلسه" placeholder="مثلاً AB-1405-01" />
        <BaseInput v-model="drawingUrl" label="مرجع نقشه As-Built (اختیاری)" placeholder="/demo/as-built/01" dir="ltr" />
        <label class="grid gap-1 text-xs text-muted">
          توضیحات فنی دفتر فنی
          <textarea
            v-model="remarks"
            rows="2"
            class="w-full rounded border bg-card px-3 py-2 text-sm text-ink"
            placeholder="توضیحات تطبیق نقشه ازبیلت..."
          />
        </label>

        <div v-if="preview" class="rounded-lg border bg-canvas p-3 text-xs grid gap-1 tabular-nums">
          <div class="flex justify-between">
            <span class="text-muted">اختلاف حجم (واقعی − مجازی):</span>
            <strong :class="preview.diff === 0 ? 'text-success' : 'text-warning'">
              {{ preview.diff > 0 ? '+' : '' }}{{ faNumber(preview.diff) }} {{ row.statement.virtual.volume.unit }}
              <template v-if="preview.pct !== null">({{ faNumber(Number(preview.pct.toFixed(1))) }}٪)</template>
            </strong>
          </div>
          <div class="flex justify-between">
            <span class="text-muted">مبلغ واقعی برآوردی:</span>
            <strong>{{ faRial(preview.actualRial) }}</strong>
          </div>
          <div class="flex justify-between">
            <span class="text-muted">اختلاف ریالی:</span>
            <strong>{{ faRial(preview.deltaRial) }}</strong>
          </div>
        </div>

        <BaseButton type="submit" variant="primary" :disabled="pending || !Number.isFinite(volumeValue) || volumeValue < 0">
          <CheckCircle2 :size="16" />
          <span>ذخیره برداشت واقعی دفتر فنی</span>
        </BaseButton>
      </form>

      <div v-else-if="row.statement.status !== 'virtual'" class="rounded-lg border p-3 text-xs grid gap-1.5 tabular-nums">
        <strong class="text-ink">برداشت واقعی ثبت‌شده</strong>
        <div>مقدار: {{ faNumber(row.statement.actual.volume.value) }} {{ row.statement.actual.volume.unit }} ({{ faRial(row.statement.actual.amountRial) }})</div>
        <div v-if="row.statement.actual.measuredDate">تاریخ برداشت: {{ fa(row.statement.actual.measuredDate) }}</div>
        <div v-if="row.statement.actual.sheetNumber">شماره برگه: {{ row.statement.actual.sheetNumber }}</div>
        <div v-if="row.statement.actual.remarks">توضیحات: {{ row.statement.actual.remarks }}</div>
      </div>

      <div v-if="row.linkedDeductions.length" class="rounded-lg border border-danger/30 bg-danger/5 p-3 text-xs grid gap-1.5">
        <strong class="text-danger">کسورات مغایرت مصالح مرتبط ({{ fa(row.linkedDeductions.length) }})</strong>
        <div v-for="d in row.linkedDeductions" :key="d.varianceDecisionId" class="flex justify-between gap-2 tabular-nums">
          <span>{{ d.materialName }} ({{ faNumber(d.variance) }} {{ d.unit }})</span>
          <strong class="text-danger">{{ d.amountRial !== null ? faRial(d.amountRial) : 'ثبت‌نشده' }}</strong>
        </div>
      </div>

      <div class="rounded-lg border p-3 text-xs grid gap-1.5">
        <strong class="text-ink">زنجیره امضاها و ممیزی</strong>
        <div class="flex justify-between"><span class="text-muted">۱. سرپرست کارگاه:</span><span>{{ row.signatures.supervisor }}</span></div>
        <div class="flex justify-between"><span class="text-muted">۲. مدیر اجرایی:</span><span>{{ row.signatures.executive }}</span></div>
        <div class="flex justify-between"><span class="text-muted">۳. کنترل پروژه:</span><span>{{ row.signatures.control }}</span></div>
        <div class="flex justify-between">
          <span class="text-muted">۴. دفتر فنی (As-Built):</span>
          <span>{{ row.signatures.technicalOffice ?? 'در انتظار ثبت' }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-muted">۵. مدیر پروژه (تأیید نهایی):</span>
          <span>
            {{ row.signatures.projectManager ?? 'در انتظار تصویب' }}
            <template v-if="row.statement.status === 'finalApproved'">
              · {{ jalaliTime(row.statement.final.approval.signedAt) }}
            </template>
          </span>
        </div>
      </div>
    </div>
  </BaseDrawer>
</template>
