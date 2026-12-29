<script setup lang="ts">
import { ExternalLink } from 'lucide-vue-next'
import type { CatalogEvidence } from '../../types/catalog'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'

defineProps<{ candidates: CatalogEvidence[]; evidences: CatalogEvidence[] }>()
function isExternal(url: string) {
  return /^https?:\/\//i.test(url)
}
</script>

<template>
  <BaseCard v-if="candidates.length" data-testid="catalog-candidates">
    <template #header>نرخ‌های کاندید <bdi dir="ltr">V17</bdi></template>
    <table class="w-full table-fixed text-start text-xs leading-5">
      <thead class="text-muted">
        <tr>
          <th class="w-1/2 pb-2 text-start">روش اجرا</th>
          <th class="pb-2">اکیپ (نفر)</th>
          <th class="pb-2">خروجی ۸ ساعته</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in candidates" :key="c.evidenceCode" class="border-t">
          <td class="py-2 pe-1">
            <p class="font-medium">{{ c.methodTitle }}</p>
            <bdi dir="ltr" class="text-muted">{{ c.evidenceCode }}</bdi>
            <p class="text-muted">{{ c.candidateStatus }}</p>
          </td>
          <td class="text-center">{{ fa(c.equivalentCrew ?? '—') }}</td>
          <td dir="ltr" class="text-center" :data-value="c.output8h">
            <strong v-if="c.output8h" class="text-sm text-primary">{{ fa(Number(c.output8h).toFixed(2)) }}</strong>
            <p class="text-muted">{{ fa(c.output8h ?? '—') }}</p>
          </td>
        </tr>
      </tbody>
    </table>
  </BaseCard>
  <BaseCard v-if="evidences.length">
    <template #header>شواهد پژوهشی</template>
    <ul class="grid gap-4 text-xs leading-6">
      <li v-for="e in evidences" :key="e.id" class="border-b pb-3 last:border-0 last:pb-0">
        <strong class="text-sm">{{ e.methodTitle }}</strong>
        <bdi dir="ltr" class="ms-2 text-muted">{{ e.evidenceCode }}</bdi>
        <p>{{ e.grade }}</p>
        <div class="my-2 flex flex-wrap gap-x-4 rounded-lg bg-canvas p-2 text-primary">
          <span>نفرساعت / {{ e.unit }} · {{ fa(e.manHoursPerUnit ?? '—') }}</span>
          <span>خروجی ۸ ساعته · {{ fa(e.output8h ?? '—') }} {{ e.unit }}</span>
        </div>
        <p class="mb-1 text-muted">{{ e.limitation }}</p>
        <a v-if="isExternal(e.sourceUrl)" :href="e.sourceUrl" target="_blank" rel="noopener noreferrer"
          class="inline-flex items-center gap-1 text-primary underline">
          <ExternalLink :size="14" /> <bdi>{{ e.sourceRef || 'مشاهده منبع' }}</bdi>
        </a>
        <p v-else>{{ e.sourceRef }}</p>
      </li>
    </ul>
  </BaseCard>
</template>
