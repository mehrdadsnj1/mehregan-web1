<script setup lang="ts">
import { Download, Search } from 'lucide-vue-next'
import type { StageFilter } from '../../composables/useStatements'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'

defineProps<{
  contractors: { id: string; name: string; trade: string }[]
  floors: { id: string; label: string }[]
  specialties: string[]
  counts: { all: number; virtual: number; actual: number; discrepancy: number; finalApproved: number }
  pending: boolean
}>()

const contractorId = defineModel<string>('contractorId', { required: true })
const floorId = defineModel<string>('floorId', { required: true })
const specialty = defineModel<string>('specialty', { required: true })
const stageFilter = defineModel<StageFilter>('stageFilter', { required: true })
const search = defineModel<string>('search', { required: true })
const showRial = defineModel<boolean>('showRial', { required: true })

defineEmits<{ export: [] }>()

const tabs: { key: StageFilter; label: string }[] = [
  { key: 'all', label: 'همه ردیف‌ها' },
  { key: 'virtual', label: 'مجازی / در انتظار برداشت' },
  { key: 'actual', label: 'برداشت ثبت‌شده' },
  { key: 'discrepancy', label: 'دارای اختلاف' },
  { key: 'finalApproved', label: 'تأیید نهایی و قفل‌شده' },
]
</script>
<template>
  <BaseCard class="grid gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-lg font-bold text-ink">تطابق و تصویب صورت‌وضعیت پیمانکاران</h1>
        <p class="text-xs text-muted">مقایسه صورت‌وضعیت مجازی (خودکار از گزارش کار)، برداشت واقعی دفتر فنی (As-Built) و کسورات مصالح</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-md border bg-surface p-0.5 text-xs">
          <button
            type="button"
            class="rounded px-2.5 py-1.5 font-medium transition"
            :class="showRial ? 'bg-card text-primary shadow-xs' : 'text-muted'"
            @click="showRial = true"
          >
            ریزمتره احجام + ریال
          </button>
          <button
            type="button"
            class="rounded px-2.5 py-1.5 font-medium transition"
            :class="!showRial ? 'bg-card text-primary shadow-xs' : 'text-muted'"
            @click="showRial = false"
          >
            فقط احجام
          </button>
        </div>
        <BaseButton variant="outline" :disabled="pending" @click="$emit('export')">
          <Download :size="16" />
          <span>خروجی اکسل صورت‌وضعیت</span>
        </BaseButton>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <BaseSelect
        v-model="contractorId"
        label="پیمانکار"
        :options="[
          { value: '', label: 'همه پیمانکاران' },
          ...contractors.map((c) => ({ value: c.id, label: `${c.name} (${c.trade})` })),
        ]"
      />
      <BaseSelect
        v-model="floorId"
        label="طبقه"
        :options="[{ value: '', label: 'همه طبقات' }, ...floors.map((f) => ({ value: f.id, label: fa(f.label) }))]"
      />
      <BaseSelect
        v-model="specialty"
        label="رشته تخصصی"
        :options="[{ value: '', label: 'همه رشته‌ها' }, ...specialties.map((s) => ({ value: s, label: s }))]"
      />
      <div class="relative">
        <BaseInput v-model="search" label="جستجو" placeholder="فعالیت، واحد، کد WBS یا پیمانکار..." />
        <Search :size="15" class="pointer-events-none absolute end-3 bottom-2.5 text-muted" />
      </div>
    </div>

    <div class="flex flex-wrap gap-1.5 border-t pt-2.5">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition"
        :class="stageFilter === tab.key ? 'bg-primary text-white' : 'bg-surface text-muted hover:text-ink'"
        @click="stageFilter = tab.key"
      >
        <span>{{ tab.label }}</span>
        <span class="rounded bg-black/10 px-1.5 py-0.5 text-[11px] tabular-nums">{{ fa(counts[tab.key]) }}</span>
      </button>
    </div>
  </BaseCard>
</template>
