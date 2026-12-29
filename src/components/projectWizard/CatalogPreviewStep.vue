<script setup lang="ts">
import { computed } from 'vue'
import { toJalaali } from 'jalaali-js'
import { AlertTriangle, CalendarRange, ClipboardCheck, Diamond, Link2 } from 'lucide-vue-next'
import { expandNodes } from '../../engines/catalogLbs'
import type { CatalogPreview, CatalogWorkspace } from '../../types/catalog'
import { fa, faQuantity } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const props = defineProps<{ preview: CatalogPreview; draft: CatalogWorkspace }>()

const locationNames = computed(() => {
  const expanded = expandNodes(props.draft.lbsNodes, props.draft.archetypes)
  return new Map(expanded.map((n) => [n.id, n.name]))
})

const metrics = computed(() => [
  { label: 'فعالیت‌های زمان‌بندی', value: props.preview.tasks.length },
  { label: 'مدت کل (روز کاری)', value: props.preview.summary.totalDays },
  { label: 'فعالیت‌های بحرانی', value: props.preview.summary.criticalCount },
  { label: 'نقاط عطف', value: props.preview.summary.milestones },
  { label: 'روابط برقرارشده', value: props.preview.summary.resolvedRelations },
  { label: 'کنترل‌های کیفیت', value: props.preview.summary.gateCount },
])

const reasonLabels: Record<'omitted' | 'spatial' | 'cycle', string> = {
  omitted: 'پیش‌نیاز انتخاب‌نشده',
  spatial: 'عدم تطابق مکانی',
  cycle: 'چرخه منطقی',
}

const gateEntries = computed(() =>
  Object.entries(props.preview.gateCounts).sort(([a], [b]) => a.localeCompare(b)),
)

function jalaliDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number) as [number, number, number]
    const { jy, jm, jd } = toJalaali(year, month, day)
    return fa(`${jy}/${jm}/${jd}`)
  }
  return fa(value)
}

function placeLabel(lbsNodeId?: string) {
  if (!lbsNodeId) return ''
  return locationNames.value.get(lbsNodeId) ?? lbsNodeId
}
</script>

<template>
  <div class="grid min-w-0 grid-cols-1 gap-4">
    <BaseCard class="min-w-0">
      <template #header>
        <span class="flex items-center gap-2">
          <CalendarRange :size="18" class="text-primary" />پیش‌نمایش زمان‌بندی پروژه
        </span>
        <StatusBadge variant="gold">بدون ذخیره نهایی</StatusBadge>
      </template>

      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div
          v-for="m in metrics"
          :key="m.label"
          class="grid gap-1 rounded-lg border bg-canvas p-3"
        >
          <span class="text-xs text-muted">{{ m.label }}</span>
          <strong class="text-xl text-primary">{{ fa(m.value) }}</strong>
        </div>
      </div>

      <div v-if="gateEntries.length" class="mt-4 flex flex-wrap items-center gap-2 border-t pt-3 text-xs">
        <span class="flex items-center gap-1 font-bold text-muted">
          <ClipboardCheck :size="15" class="text-primary" />کنترل‌های فعال:
        </span>
        <StatusBadge v-for="[code, count] in gateEntries" :key="code" variant="neutral">
          <bdi dir="ltr">{{ code }}</bdi> · {{ fa(count) }}
        </StatusBadge>
      </div>
    </BaseCard>

    <BaseCard v-if="preview.unresolvedRelations.length" class="min-w-0 border-accent/50">
      <template #header>
        <span class="flex items-center gap-2 text-[#755721]">
          <AlertTriangle :size="17" />روابط حل‌نشده ({{ fa(preview.unresolvedRelations.length) }})
        </span>
      </template>
      <p class="mb-3 text-xs leading-6 text-muted">
        این روابط از بانک مادر در پیش‌نویس فعلی برقرار نشدند و مانع انتشار نیستند؛ در صورت نیاز پیش‌نیاز یا پیوند مکانی را تکمیل کنید.
      </p>
      <ul class="max-h-60 divide-y overflow-auto text-xs leading-6">
        <li
          v-for="(rel, index) in preview.unresolvedRelations"
          :key="index"
          class="grid gap-1 py-2.5 first:pt-0 last:pb-0"
        >
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge variant="gold">{{ reasonLabels[rel.reason] }}</StatusBadge>
            <span class="flex items-center gap-1 font-medium">
              <Link2 :size="13" class="text-muted" />
              <bdi dir="ltr">{{ rel.predecessorCode }}</bdi>
              ←
              <bdi dir="ltr">{{ rel.successorCode }}</bdi>
            </span>
            <StatusBadge>{{ rel.relType }}</StatusBadge>
            <span v-if="rel.lagDays" class="text-muted">وقفه {{ fa(rel.lagDays) }} روز</span>
            <span class="text-muted">دامنه: {{ rel.spatialScope }}</span>
          </div>
          <p class="text-muted">{{ rel.message }}</p>
        </li>
      </ul>
    </BaseCard>

    <BaseCard class="min-w-0">
      <template #header>
        <span>جدول فعالیت‌های محاسبه‌شده ({{ fa(preview.tasks.length) }})</span>
      </template>
      <p v-if="!preview.tasks.length" class="py-4 text-center text-sm text-muted">
        هیچ فعالیتی برای انتشار تولید نشده است.
      </p>
      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[640px] text-start text-xs">
          <thead class="border-b bg-canvas text-muted">
            <tr>
              <th class="p-2.5 text-start">فعالیت و مکان</th>
              <th class="p-2.5 text-start">مقدار / راندمان</th>
              <th class="p-2.5 text-center">مدت</th>
              <th class="p-2.5 text-center">شروع</th>
              <th class="p-2.5 text-center">پایان</th>
              <th class="p-2.5 text-start">کنترل‌ها</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="t in preview.tasks" :key="t.id" class="hover:bg-canvas/60">
              <td class="p-2.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <Diamond
                    v-if="t.isMilestone"
                    :size="12"
                    class="shrink-0 fill-current"
                    :class="t.isCritical ? 'text-danger' : 'text-primary'"
                  />
                  <span v-else-if="t.isCritical" class="size-2 shrink-0 rounded-full bg-danger" />
                  <bdi v-if="t.catalogWbsCode" dir="ltr" class="text-muted">{{ fa(t.catalogWbsCode) }}</bdi>
                  <strong class="font-medium">{{ t.name }}</strong>
                  <StatusBadge v-if="t.isCritical" variant="danger">بحرانی</StatusBadge>
                </div>
                <div v-if="placeLabel(t.lbsNodeId)" class="mt-0.5 text-[11px] text-muted">
                  {{ placeLabel(t.lbsNodeId) }}
                  <span v-if="t.lotIndex && t.lotIndex > 1">· بخش {{ fa(t.lotIndex) }}</span>
                </div>
              </td>
              <td class="p-2.5">
                <template v-if="t.isMilestone">
                  <StatusBadge variant="gold">نقطه عطف</StatusBadge>
                </template>
                <template v-else-if="t.durationMode === 'rate_based'">
                  <div>{{ faQuantity(t.volume.value, t.volume.unit) }}</div>
                  <div v-if="t.dailyRate" class="text-[11px] text-muted">
                    نرخ {{ faQuantity(t.dailyRate, t.volume.unit) }}/روز · {{ fa(t.crews) }} اکیپ
                  </div>
                </template>
                <template v-else>
                  <span class="text-muted">مدت دستی · {{ fa(t.crews) }} اکیپ</span>
                </template>
              </td>
              <td class="p-2.5 text-center font-medium">{{ fa(t.durationDays) }} روز</td>
              <td dir="ltr" class="p-2.5 text-center">{{ jalaliDate(t.startDate) }}</td>
              <td dir="ltr" class="p-2.5 text-center">{{ jalaliDate(t.finishDate) }}</td>
              <td class="p-2.5">
                <div v-if="t.gateCodes.length" class="flex flex-wrap gap-1">
                  <StatusBadge v-for="code in t.gateCodes" :key="code" variant="neutral">
                    <bdi dir="ltr">{{ code }}</bdi>
                  </StatusBadge>
                </div>
                <span v-else class="text-muted">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </BaseCard>
  </div>
</template>
