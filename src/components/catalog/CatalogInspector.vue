<script setup lang="ts">
import { computed } from 'vue'
import { durationLabels } from '../../engines/catalogTree'
import type { CatalogDetail } from '../../types/catalog'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import CatalogRates from './CatalogRates.vue'

const { detail } = defineProps<{ detail: CatalogDetail }>()
const node = computed(() => detail.node)
const norm = computed(() => detail.norm)
const groups = computed(() => [
  { title: 'پیش‌نیاز', edges: detail.incoming, field: 'predecessorCode' },
  { title: 'پس‌نیاز', edges: detail.outgoing, field: 'successorCode' },
] as const)
</script>
<template>
  <div class="grid min-w-0 grid-cols-1 gap-4 wrap-anywhere">
    <BaseCard>
      <div class="flex flex-wrap items-center gap-2 text-muted">
        <bdi dir="ltr" class="text-primary">{{ node.code }}</bdi>
        <StatusBadge>{{ node.kind }}</StatusBadge>
        <span class="text-xs">سطح {{ fa(node.depth) }}</span>
      </div>
      <h2 class="my-3 text-lg font-bold">{{ node.title }}</h2>
      <dl v-if="node.schedulable" class="grid grid-cols-2 gap-3 border-t pt-3">
        <div><dt>واحد سنجش</dt><dd>{{ node.unit }}</dd></div>
        <div><dt>تخصص پیش‌فرض</dt><dd>{{ node.defaultSpecialty }}</dd></div>
        <div class="col-span-2"><dt>الگوی پیشنهادی LBS</dt><dd>{{ node.suggestedLbsPattern }}</dd></div>
      </dl>
      <p class="mt-3 text-xs leading-6 text-muted">وضعیت مصوبه · {{ node.approvalNote }}</p>
    </BaseCard>
    <BaseCard v-if="norm">
      <template #header>راندمان پایه RBS</template>
      <template #actions><StatusBadge variant="gold">{{ durationLabels[norm.durationMode] }}</StatusBadge></template>
      <dl class="flex flex-wrap gap-5 rounded-lg bg-canvas p-3">
        <div v-if="norm.durationMode === 'rate_based'">
          <dt>نرخ پایه</dt>
          <dd class="text-primary">
            <strong data-testid="catalog-rate" :data-value="norm.baseDailyRate" class="text-lg">
              {{ fa(norm.baseDailyRate ?? '—') }}
            </strong>
            {{ norm.unit }}/روز
          </dd>
        </div>
        <div v-if="norm.baseCrewSize">
          <dt>اکیپ پایه</dt><dd>{{ fa(norm.baseCrewSize) }} نفر</dd>
        </div>
        <div><dt>درجه اطمینان</dt><dd><bdi dir="ltr">{{ norm.confidenceGrade }}</bdi></dd></div>
      </dl>
      <p class="mt-3 text-sm">{{ norm.researchStatus }} · {{ norm.approvalStatus }}</p>
      <p v-if="norm.actionNote" class="mt-1 text-xs leading-6 text-muted">{{ norm.actionNote }}</p>
    </BaseCard>
    <CatalogRates :candidates="detail.candidates" :evidences="detail.evidences" />
    <BaseCard v-if="node.schedulable">
      <template #header>روابط فعالیت (REL)</template>
      <div class="grid gap-4 text-xs sm:grid-cols-2">
        <div v-for="group in groups" :key="group.field">
          <h3 class="font-bold">{{ group.title }} ({{ fa(group.edges.length) }})</h3>
          <ul class="divide-y leading-6">
            <li v-for="edge in group.edges" :key="edge.id" class="py-2">
              <div class="flex flex-wrap items-center gap-2">
                <bdi dir="ltr">{{ edge[group.field] }}</bdi>
                <StatusBadge>{{ edge.relType }}</StatusBadge>
                <span>وقفه <bdi dir="ltr">{{ fa(edge.lagDays) }}</bdi> روز</span>
              </div>
              <p>دامنه مکانی · {{ edge.spatialScope }}</p>
              <p class="text-muted">شرط فعال‌سازی · {{ edge.activationCondition }}</p>
              <p v-if="edge.note">{{ edge.note }}</p>
            </li>
          </ul>
        </div>
      </div>
    </BaseCard>
    <BaseCard v-if="node.schedulable" data-testid="catalog-gates">
      <template #header>کنترل‌های آمادگی و کیفیت</template>
      <ul class="divide-y leading-6">
        <li v-for="gate in detail.gates" :key="gate.code" class="py-3 first:pt-0 last:pb-0">
          <StatusBadge variant="gold">{{ gate.code }}</StatusBadge>
          <strong class="ms-2">{{ gate.title }}</strong>
          <p class="mt-1">{{ gate.criteria }}</p>
          <p v-if="gate.condition" class="text-xs leading-6 text-muted">{{ gate.condition }}</p>
        </li>
      </ul>
      <p v-if="!detail.gates.length" class="text-muted">برای این فعالیت کنترلی تعریف نشده است.</p>
    </BaseCard>
  </div>
</template>

<style scoped>
@reference "../../style.css";
dt { @apply mb-1 text-xs text-muted; }
dd { @apply font-medium; }
</style>
