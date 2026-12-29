<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown, ChevronLeft, FoldVertical, Search, UnfoldVertical } from 'lucide-vue-next'
import { durationLabels, filterCatalog, flattenTree, visibleRows } from '../../engines/catalogTree'
import type { CatalogTreeNode } from '../../types/catalog'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import EmptyState from '../ui/EmptyState.vue'

const props = defineProps<{
  nodes: CatalogTreeNode[]
  checked?: string[]
  active?: string
  disabled?: boolean
}>()
const emit = defineEmits<{
  select: [node: CatalogTreeNode]
  toggle: [codes: string[], checked: boolean]
}>()
const q = ref('')
const branch = ref('')
const schedulableOnly = ref(false)
const list = ref<HTMLElement>()
const collapsed = ref(new Set<string>())
const selected = computed(() => new Set(props.checked))
const groups = computed(() => flattenTree(props.nodes).filter(n => n.children.length).map(n => n.code))
const matches = computed(() => filterCatalog(props.nodes, {
  q: q.value, branch: branch.value, schedulableOnly: schedulableOnly.value,
}))
const rows = computed(() => visibleRows(matches.value, collapsed.value).map(row => ({
  ...row,
  count: props.checked ? row.codes.filter(code => selected.value.has(code)).length : 0,
})))

function foldAll(fold: boolean) {
  collapsed.value = new Set(fold ? groups.value : [])
  if (list.value) list.value.scrollTop = 0
}
function fold(code: string) {
  if (collapsed.value.has(code)) collapsed.value.delete(code)
  else collapsed.value.add(code)
}
function select(node: CatalogTreeNode, expandable: boolean) {
  if (expandable) fold(node.code)
  emit('select', node)
}
watch([q, branch, schedulableOnly], () => foldAll(false))
</script>

<template>
  <BaseCard class="min-w-0 overflow-hidden rounded-xl">
    <div class="-m-5">
      <div class="grid gap-3 border-b p-4">
        <label class="flex items-center gap-2 rounded-lg border bg-canvas px-3 py-2 text-muted">
          <Search :size="17" />
          <input
            v-model="q" type="search" data-testid="catalog-search"
            aria-label="جستجوی کد یا عنوان فعالیت" placeholder="جستجوی کد یا عنوان فعالیت…"
            class="min-w-0 flex-1 text-sm text-ink"
          />
        </label>
        <div role="group" aria-label="شاخه" class="flex flex-wrap gap-1">
          <button type="button" class="chip" :aria-pressed="!branch" @click="branch = ''">همه</button>
          <button
            v-for="root in nodes" :key="root.code" type="button" class="chip"
            :title="root.title" :aria-label="root.code + ' ' + root.title"
            :aria-pressed="branch === root.code" @click="branch = root.code"
          >{{ fa(root.code) }}</button>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <BaseToggle v-model="schedulableOnly">فقط اقلام قابل برنامه‌ریزی</BaseToggle>
          <div class="flex items-center gap-1 text-muted">
            <button type="button" class="p-1" title="باز کردن همه" aria-label="باز کردن همه"
              :disabled="schedulableOnly || !collapsed.size" @click="foldAll(false)">
              <UnfoldVertical :size="17" />
            </button>
            <button type="button" class="p-1" title="بستن همه" aria-label="بستن همه"
              :disabled="schedulableOnly || !groups.length" @click="foldAll(true)">
              <FoldVertical :size="17" />
            </button>
          </div>
        </div>
      </div>
      <div ref="list" class="max-h-[50dvh] divide-y divide-border/60 overflow-auto lg:max-h-[60dvh]">
        <EmptyState v-if="!rows.length" title="موردی با این مشخصات پیدا نشد" />
        <div
          v-for="{ node, children, codes, count } in rows" :key="node.code"
          class="catalog-row flex items-center gap-1.5 border-s-[3px] pe-2 text-[13px]"
          :class="[
            node.code === active ? 'border-s-primary bg-surface' : 'border-s-transparent hover:bg-canvas',
            !node.schedulable && 'bg-canvas/60 font-bold',
          ]"
          :style="{ paddingInlineStart: (schedulableOnly ? 1 : node.depth) * 0.6 + 'rem' }"
          :data-depth="node.depth"
        >
          <input v-if="checked" type="checkbox" class="size-4 shrink-0 accent-primary"
            :aria-label="'انتخاب ' + node.code + ' ' + node.title" :data-testid="'catalog-check-' + node.code"
            :disabled="disabled || !codes.length" :checked="!!codes.length && count === codes.length"
            :indeterminate="count > 0 && count < codes.length"
            @change="emit('toggle', codes, count !== codes.length)" />
          <button
            type="button" class="flex min-w-0 flex-1 flex-wrap items-center gap-2 py-3 text-start"
            :aria-pressed="active === node.code" :data-testid="'catalog-node-' + node.code"
            :aria-expanded="children.length ? !collapsed.has(node.code) : undefined"
            @click="select(node, !!children.length)"
          >
            <component v-if="children.length" :is="collapsed.has(node.code) ? ChevronLeft : ChevronDown"
              :size="16" class="text-primary" />
            <bdi dir="ltr" class="text-xs text-muted">{{ node.code }}</bdi>
            <span class="min-w-20 flex-1 wrap-anywhere">{{ node.title }}</span>
            <span v-if="children.length" class="text-xs font-normal text-muted">{{ fa(codes.length) }} قلم</span>
            <span v-if="node.durationMode" class="flex w-full flex-wrap items-center gap-1.5 text-xs text-muted">
              <span class="rounded bg-primary/10 px-1.5 py-0.5 text-primary">{{ durationLabels[node.durationMode] }}</span>
              <template v-if="node.durationMode === 'rate_based'">
                <span>{{ fa(node.baseDailyRate ?? '—') }} {{ node.unit }}/روز</span>
                <span v-if="node.baseCrewSize != null">• اکیپ {{ fa(node.baseCrewSize) }} نفره</span>
              </template>
              <bdi v-if="node.confidenceGrade" dir="ltr" title="درجه اطمینان"
                class="rounded border bg-card px-1.5 font-bold">{{ node.confidenceGrade }}</bdi>
              <span v-if="node.candidateCount" class="rounded-full bg-accent/20 px-2 py-0.5 text-[#755721]">
                {{ fa(node.candidateCount) }} کاندید
              </span>
            </span>
          </button>
        </div>
      </div>
      <p class="border-t bg-canvas/50 px-4 py-2 text-xs text-muted" role="status">
        {{ fa(rows.length) }} ردیف نمایان
      </p>
    </div>
  </BaseCard>
</template>

<style scoped>
@reference "../../style.css";
.chip { @apply rounded-md bg-canvas px-2.5 py-1.5 text-xs text-muted hover:bg-surface; }
.chip[aria-pressed="true"] { @apply bg-primary text-white; }
.catalog-row { content-visibility: auto; contain-intrinsic-block-size: auto 5rem; }
</style>
