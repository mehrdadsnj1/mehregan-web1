<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { ArrowUp, Library, LockKeyhole, Network } from 'lucide-vue-next'
import BaseCard from '../components/ui/BaseCard.vue'
import BaseButton from '../components/ui/BaseButton.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import StatusBadge from '../components/ui/StatusBadge.vue'
import CatalogTree from '../components/catalog/CatalogTree.vue'
import CatalogInspector from '../components/catalog/CatalogInspector.vue'
import { catalog } from '../services/adapters'
import type { CatalogTreeNode } from '../types/catalog'
import { fa } from '../utils/persian'

const LegacyWbsExcel = defineAsyncComponent(() => import('../components/catalog/LegacyWbsExcel.vue'))

const active = ref('')
const tree = ref<HTMLElement>()
const inspector = ref<HTMLElement>()

const releases = useQuery({ queryKey: ['catalog', 'releases'], queryFn: catalog.releases })
const release = computed(() => releases.data.value?.[0])
const version = computed(() => release.value?.version ?? '')
const { data: nodes, error: treeError, refetch: reloadTree } = useQuery({
  queryKey: ['catalog', 'tree', version],
  queryFn: () => catalog.tree(version.value),
  enabled: computed(() => !!version.value),
  staleTime: Infinity,
})
const { data: detail, error: detailError, refetch: reloadDetail } = useQuery({
  queryKey: ['catalog', 'node', version, active],
  queryFn: () => catalog.node(version.value, active.value),
  enabled: computed(() => !!version.value && !!active.value),
  staleTime: Infinity,
})
const failure = computed(() => releases.error.value ?? treeError.value)
function retry() {
  if (releases.error.value) void releases.refetch()
  else void reloadTree()
}
async function inspect(node: CatalogTreeNode) {
  active.value = node.code
  if (node.schedulable && window.matchMedia('(max-width: 1023px)').matches) {
    await nextTick()
    inspector.value?.scrollIntoView({ block: 'start' })
  }
}
</script>

<template>
  <div class="mx-auto grid min-w-0 max-w-[1440px] grid-cols-1 gap-5 pb-20">
    <BaseCard class="rounded-xl">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <Library :size="21" class="text-primary" />
          <h2 class="text-base font-bold">بانک مادر <bdi dir="ltr">WBS + RBS</bdi></h2>
          <StatusBadge v-if="release" variant="gold">
            <LockKeyhole :size="13" />نسخه منتشرشده <bdi dir="ltr">{{ release.version }}</bdi>
          </StatusBadge>
        </div>
        <div v-if="release" class="flex flex-wrap gap-3 text-xs text-muted">
          <span data-testid="catalog-count">{{ fa(release.counts.nodes) }} ردیف</span>
          <span class="font-bold text-primary">{{ fa(release.counts.schedulable) }} قلم قابل برنامه‌ریزی</span>
        </div>
      </div>
    </BaseCard>
    <div v-if="failure" role="alert" class="text-danger">
      {{ failure.message }}
      <BaseButton variant="ghost" @click="retry">تلاش مجدد</BaseButton>
    </div>
    <EmptyState v-else-if="releases.data.value?.length === 0" title="نسخه منتشرشده‌ای در دسترس نیست" />
    <p v-else-if="!nodes" role="status">در حال دریافت بانک مادر…</p>
    <div v-else class="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <div ref="tree" class="min-w-0 scroll-mt-24 lg:sticky lg:top-24 lg:order-2 lg:col-span-6">
        <CatalogTree :nodes="nodes" :active="active" @select="inspect" />
      </div>
      <div ref="inspector" class="min-w-0 scroll-mt-24 lg:col-span-6">
        <BaseButton v-if="active" variant="ghost" class="mb-2 lg:hidden"
          @click="tree?.scrollIntoView({ block: 'start' })">
          <ArrowUp :size="16" /> بازگشت به درخت
        </BaseButton>
        <BaseCard v-if="!active">
          <EmptyState title="جزئیات ردیف">
            <template #icon><Network :size="28" /></template>
            برای مشاهده راندمان، روابط و کنترل‌ها، یک ردیف از درخت انتخاب کنید.
          </EmptyState>
        </BaseCard>
        <div v-else-if="detailError" role="alert" class="text-danger">
          {{ detailError.message }}
          <BaseButton variant="ghost" @click="reloadDetail()">تلاش مجدد</BaseButton>
        </div>
        <CatalogInspector v-else-if="detail" :detail="detail" />
        <p v-else role="status">در حال دریافت جزئیات…</p>
      </div>
    </div>
    <component :is="LegacyWbsExcel" v-if="LegacyWbsExcel" />
  </div>
</template>
