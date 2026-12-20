<script setup lang="ts">
import { computed } from 'vue'
import { ClipboardCheck, FileClock, BadgeCheck, PackageSearch, Search } from 'lucide-vue-next'
import { stages } from '../../engines/dailyReportRules'
import { varianceStates, type ReviewFilters } from '../../composables/useApprovalsVariance'
import BaseCard from '../ui/BaseCard.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import MetricCard from '../ui/MetricCard.vue'

const metrics = [
  { value: 'submitted', label: 'در انتظار مدیر اجرایی', icon: FileClock, tone: 'gold' },
  { value: 'fieldApproved', label: 'در انتظار کنترل پروژه', icon: ClipboardCheck, tone: 'muted' },
  { value: 'approved', label: 'تأیید نهایی‌شده', icon: BadgeCheck, tone: 'primary' },
  { value: 'discrepancy', label: 'مغایرت نیازمند تصمیم مدیر پروژه', icon: PackageSearch, tone: 'danger' },
] as const
defineProps<{
  floors: { value: string; label: string }[]
  kpis: Record<(typeof metrics)[number]['value'], number>
}>()
defineEmits<{ focus: [status: string] }>()
const tab = defineModel<string>('tab', { required: true })
const filter = defineModel<ReviewFilters>('filter', { required: true })
const tabs = [
  { value: 'reports', label: 'کارتابل تأیید گزارش کار' },
  { value: 'variance', label: 'پایش مغایرت مصالح (انبار در برابر کارگاه)' },
]
const periods = [
  { value: 'all', label: 'همه سوابق' },
  { value: 'weekly', label: 'هفتگی · ۷ روز اخیر' },
  { value: 'monthly', label: 'ماهانه · ۳۰ روز اخیر' },
]
const statuses = computed(() => [
  { value: '', label: 'همه وضعیت‌ها' },
  ...Object.entries(tab.value === 'reports' ? stages : varianceStates)
    .filter(([value]) => value !== 'draft')
    .map(([value, s]) => ({ value, label: s.label })),
])
</script>
<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <MetricCard
      v-for="m in metrics"
      :key="m.value"
      :icon="m.icon"
      :tone="m.tone"
      :label="m.label"
      :value="kpis[m.value]"
      :active="filter.status === m.value"
      @click="$emit('focus', m.value)"
    />
  </div>
  <BaseCard class="[&>div]:p-3! sm:[&>div]:px-5!">
    <BaseTabs
      v-model="tab"
      :tabs="tabs"
      class="max-sm:grid max-sm:grid-cols-[2fr_3fr] max-sm:gap-1 max-sm:text-xs font-semibold"
    />
    <div class="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <div class="relative col-span-2 min-w-0 flex-1 sm:min-w-48">
        <Search :size="17" class="absolute start-3 top-2.5 text-muted" />
        <BaseInput
          v-model="filter.term"
          type="search"
          aria-label="جستجو"
          class="ps-10!"
          :placeholder="
            tab === 'reports'
              ? 'جستجوی فعالیت، واحد، سرپرست یا تاریخ'
              : 'جستجوی مصالح، فعالیت، واحد یا پیمانکار'
          "
        />
      </div>
      <BaseSelect
        v-model="filter.floor"
        aria-label="طبقه"
        :options="[{ value: '', label: 'همه طبقات' }, ...floors]"
      />
      <BaseSelect v-model="filter.status" aria-label="وضعیت" :options="statuses" class="sm:min-w-48" />
      <BaseSelect
        v-if="tab === 'variance'"
        v-model="filter.period"
        aria-label="دوره پایش"
        :options="periods"
      />
    </div>
  </BaseCard>
</template>
