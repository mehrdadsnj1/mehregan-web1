<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Decimal } from 'decimal.js'
import {
  CopyCheck,
  Diamond,
  FileDown,
  FileSpreadsheet,
  FileUp,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  TableProperties,
  Trash2,
} from 'lucide-vue-next'
import type { CatalogWizard } from '../../composables/useCatalogWizard'
import { projectError } from '../../composables/useProjectSchedule'
import {
  expandNodes,
  floorNodes,
  isAdvancedNode,
  kinds,
  locationTree,
  siteNode,
} from '../../engines/catalogLbs'
import { applyExcelChanges, lineKey, newLine } from '../../engines/catalogWizard'
import { catalog } from '../../services/adapters'
import { ApiError } from '../../services/apiClient'
import type {
  Archetype,
  CatalogAmount,
  CatalogBoqPreview,
  CatalogLine,
  CatalogSelection,
} from '../../types/catalog'
import { fa, latinDigits, searchKey } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseModal from '../ui/BaseModal.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import BaseToggle from '../ui/BaseToggle.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const props = defineProps<{ wizard: CatalogWizard }>()
const d = computed(() => props.wizard.workspace.value!)
const editable = props.wizard.editable

const root = computed(() => siteNode(d.value))
const floors = computed(() => floorNodes(d.value))
const expandedNodes = computed(() => locationTree(expandNodes(d.value.lbsNodes, d.value.archetypes)))
const nodeNames = computed(() => new Map(expandedNodes.value.map((n) => [n.id, n.name])))
const advancedNodes = computed(() => d.value.lbsNodes.filter(isAdvancedNode))
const selectionMap = computed(() => new Map(d.value.selections.map((s) => [s.wbsCode, s])))

const showAdvancedTab = ref(false)
watch(
  () => advancedNodes.value.length,
  (len) => {
    if (len > 0) showAdvancedTab.value = true
  },
  { immediate: true },
)

const activeTab = ref('')
const search = ref('')
const onlyActiveInTab = ref(false)

function countOnNode(nodeId: string) {
  return d.value.boq.filter((l) => l.lbsNodeId === nodeId && l.overrideMode !== 'exclude').length
}
function countOnFloors() {
  const fIds = new Set(floors.value.map((f) => f.id))
  return d.value.boq.filter((l) => fIds.has(l.lbsNodeId) && l.overrideMode !== 'exclude').length
}
function countOnArchetype(t: Archetype) {
  return t.spaces.reduce((sum, sp) => sum + sp.boq.length, 0) + t.boq.length
}
function countOnAdvanced() {
  const ids = new Set(advancedNodes.value.map((n) => n.id))
  return d.value.boq.filter((l) => ids.has(l.lbsNodeId) && l.overrideMode !== 'exclude').length
}

const tabs = computed(() => {
  const list: { value: string; label: string }[] = [
    { value: 'site', label: `کل پروژه (${fa(countOnNode(root.value.id))})` },
  ]
  if (floors.value.length) {
    list.push({ value: 'floors', label: `طبقات (${fa(countOnFloors())})` })
  }
  for (const t of d.value.archetypes) {
    list.push({ value: 'type:' + t.id, label: `${t.name || 'تیپ'} (${fa(countOnArchetype(t))})` })
  }
  if (advancedNodes.value.length || showAdvancedTab.value) {
    list.push({ value: 'advanced', label: `مکان‌های پیشرفته (${fa(countOnAdvanced())})` })
  }
  return list
})

watch(
  tabs,
  (list) => {
    if (!list.some((t) => t.value === activeTab.value)) {
      const firstType = d.value.archetypes[0]
      activeTab.value = firstType ? 'type:' + firstType.id : 'site'
    }
  },
  { immediate: true },
)

const activeArchetype = computed(() =>
  activeTab.value.startsWith('type:')
    ? d.value.archetypes.find((t) => t.id === activeTab.value.slice(5))
    : undefined,
)

// Helper: find / toggle / update direct BOQ line on a specific LBS node (site, floor, or advanced)
function getNodeLine(nodeId: string, wbsCode: string): CatalogLine | undefined {
  return d.value.boq.find((l) => l.lbsNodeId === nodeId && l.wbsCode === wbsCode && l.lotIndex === 1)
}

function toggleNodeActivity(nodeId: string, s: CatalogSelection, enabled: boolean) {
  if (!editable.value) return
  const index = d.value.boq.findIndex(
    (l) => l.lbsNodeId === nodeId && l.wbsCode === s.wbsCode && l.lotIndex === 1,
  )
  if (enabled) {
    if (index >= 0) {
      d.value.boq[index]!.overrideMode = 'value'
    } else {
      const line = newLine(s.wbsCode, nodeId, 1)
      const spec = d.value.execution.specialties?.find((sp) => sp.specialty === s.specialty)
      if (spec) line.crews = spec.crews
      d.value.boq.push(line)
    }
  } else if (index >= 0) {
    d.value.boq.splice(index, 1)
  }
}

function setNodeValue(nodeId: string, s: CatalogSelection, raw: string) {
  if (!editable.value) return
  let line = getNodeLine(nodeId, s.wbsCode)
  if (!line) {
    toggleNodeActivity(nodeId, s, true)
    line = getNodeLine(nodeId, s.wbsCode)!
  }
  const cleaned = latinDigits(raw.trim())
  if (s.durationMode === 'rate_based') {
    line.quantity = cleaned || null
  } else if (s.durationMode === 'manual_duration') {
    line.manualDurationDays = cleaned ? Number(cleaned) : null
  }
  line.overrideMode = 'value'
}

function copyFirstFloorToAll(s: CatalogSelection) {
  if (!editable.value || floors.value.length < 2) return
  const first = getNodeLine(floors.value[0]!.id, s.wbsCode)
  if (!first) return
  for (const f of floors.value.slice(1)) {
    toggleNodeActivity(f.id, s, true)
    const target = getNodeLine(f.id, s.wbsCode)!
    target.quantity = first.quantity
    target.manualDurationDays = first.manualDurationDays
    target.crews = first.crews
  }
}

// Helper: find / toggle / update template BOQ on an archetype space
function getSpaceAmount(space: Archetype['spaces'][number], wbsCode: string): CatalogAmount | undefined {
  return space.boq.find((l) => l.wbsCode === wbsCode && l.lotIndex === 1)
}

function toggleSpaceActivity(
  t: Archetype,
  space: Archetype['spaces'][number],
  s: CatalogSelection,
  enabled: boolean,
) {
  if (!editable.value) return
  const index = space.boq.findIndex((l) => l.wbsCode === s.wbsCode && l.lotIndex === 1)
  if (enabled) {
    if (index < 0) {
      const spec = d.value.execution.specialties?.find((sp) => sp.specialty === s.specialty)
      space.boq.push({
        wbsCode: s.wbsCode,
        lotIndex: 1,
        quantity: null,
        manualDurationDays: null,
        crews: spec?.crews ?? 1,
      })
    }
  } else if (index >= 0) {
    space.boq.splice(index, 1)
    // Also clean inherited lines in d.boq referencing this archetype/space/wbsCode
    const prefix = JSON.stringify([t.id, space.id, s.wbsCode, 1])
    d.value.boq = d.value.boq.filter(
      (l) => !(l.templateSourceKey === prefix && l.overrideMode === 'inherit'),
    )
  }
}

function setSpaceValue(
  t: Archetype,
  space: Archetype['spaces'][number],
  s: CatalogSelection,
  raw: string,
) {
  if (!editable.value) return
  let row = getSpaceAmount(space, s.wbsCode)
  if (!row) {
    toggleSpaceActivity(t, space, s, true)
    row = getSpaceAmount(space, s.wbsCode)!
  }
  const cleaned = latinDigits(raw.trim())
  if (s.durationMode === 'rate_based') {
    row.quantity = cleaned || null
  } else if (s.durationMode === 'manual_duration') {
    row.manualDurationDays = cleaned ? Number(cleaned) : null
  }
}

// Compute total project quantity / count per activity across site, floors, advanced nodes, and expanded unit spaces
const projectTotals = computed(() => {
  const totals = new Map<string, { qty: Decimal; places: number; hasQty: boolean }>()
  const add = (code: string, qty: string | null, isRate: boolean) => {
    const entry = totals.get(code) ?? { qty: new Decimal(0), places: 0, hasQty: false }
    entry.places += 1
    if (isRate && qty) {
      try {
        entry.qty = entry.qty.plus(qty)
        entry.hasQty = true
      } catch {
        // Ignore partial invalid typing
      }
    }
    totals.set(code, entry)
  }

  const overrides = new Map(d.value.boq.map((l) => [lineKey(l), l]))
  const handledKeys = new Set<string>()
  const typeMap = new Map(d.value.archetypes.map((t) => [t.id, t]))

  // 1. Expand unit-type templates across all section nodes
  for (const n of d.value.lbsNodes) {
    if (n.generated || !n.archetypeId) continue
    const t = typeMap.get(n.archetypeId)
    if (!t) continue
    for (const sp of t.spaces) {
      const spaceNodeId = n.id + '/' + sp.id
      for (const row of sp.boq) {
        const s = selectionMap.value.get(row.wbsCode)
        if (!s) continue
        const key = JSON.stringify([row.wbsCode, spaceNodeId, row.lotIndex])
        handledKeys.add(key)
        const ov = overrides.get(key)
        if (ov?.overrideMode === 'exclude') continue
        const effectiveQty = ov?.overrideMode === 'value' ? ov.quantity : row.quantity
        add(row.wbsCode, effectiveQty, s.durationMode === 'rate_based')
      }
    }
  }

  // 2. Include direct lines (site, floors, advanced nodes, explicit non-template rows)
  for (const l of d.value.boq) {
    const key = lineKey(l)
    if (handledKeys.has(key)) continue
    if (l.overrideMode === 'exclude' || (l.overrideMode === 'inherit' && l.templateSourceKey)) continue
    const s = selectionMap.value.get(l.wbsCode)
    if (!s) continue
    add(l.wbsCode, l.quantity, s.durationMode === 'rate_based')
  }

  return totals
})

const unplacedCount = computed(
  () => d.value.selections.filter((s) => !(projectTotals.value.get(s.wbsCode)?.places)).length,
)

function hasActiveInCurrentTab(s: CatalogSelection) {
  if (activeTab.value === 'site') return !!getNodeLine(root.value.id, s.wbsCode)
  if (activeTab.value === 'floors') return floors.value.some((f) => !!getNodeLine(f.id, s.wbsCode))
  if (activeArchetype.value) {
    return activeArchetype.value.spaces.some((sp) => !!getSpaceAmount(sp, s.wbsCode))
  }
  if (activeTab.value === 'advanced') {
    return advancedNodes.value.some((n) => !!getNodeLine(n.id, s.wbsCode))
  }
  return false
}

const filteredSelections = computed(() => {
  const q = searchKey(search.value)
  return d.value.selections.filter((s) => {
    if (onlyActiveInTab.value && !hasActiveInCurrentTab(s)) return false
    if (!q) return true
    return searchKey(s.wbsCode + s.title + s.specialty).includes(q)
  })
})

function formatTotal(s: CatalogSelection) {
  const entry = projectTotals.value.get(s.wbsCode)
  if (!entry || !entry.places) return '—'
  if (s.durationMode === 'milestone') return `۰ روز (${fa(entry.places)} مکان)`
  if (s.durationMode === 'manual_duration') return `${fa(entry.places)} مکان`
  return entry.hasQty ? fa(entry.qty.toFixed()).replace('.', '٫') : '۰'
}

// Advanced tab quick-add
const advAddCode = ref('')
const advAddNodeId = ref('')
const advLines = computed(() => {
  const ids = new Set(advancedNodes.value.map((n) => n.id))
  return d.value.boq.filter((l) => ids.has(l.lbsNodeId))
})
function addAdvancedLine() {
  if (!editable.value) return
  const code = advAddCode.value || d.value.selections[0]?.wbsCode
  const nodeId = advAddNodeId.value || advancedNodes.value[0]?.id
  if (!code || !nodeId) return
  const s = selectionMap.value.get(code)
  if (!s) return
  const maxLot = d.value.boq
    .filter((l) => l.wbsCode === code && l.lbsNodeId === nodeId)
    .reduce((m, l) => Math.max(m, l.lotIndex), 0)
  const line = newLine(code, nodeId, maxLot + 1)
  const spec = d.value.execution.specialties?.find((sp) => sp.specialty === s.specialty)
  if (spec) line.crews = spec.crews
  d.value.boq.push(line)
}

function removeBoqLine(line: CatalogLine) {
  if (!editable.value) return
  const key = lineKey(line)
  const idx = d.value.boq.findIndex((l) => lineKey(l) === key)
  if (idx >= 0) d.value.boq.splice(idx, 1)
}

// Unit-level overrides modal
const overridesOpen = ref(false)
const unitLines = computed(() =>
  d.value.boq.filter((l) => !!l.templateSourceKey || l.lbsNodeId.includes('/')),
)

function openOverrides() {
  void props.wizard.run(async () => {
    if (editable.value && props.wizard.dirty.value) await props.wizard.save()
    overridesOpen.value = true
  })
}

function setOverrideInput(line: CatalogLine, s: CatalogSelection, raw: string) {
  const cleaned = latinDigits(raw.trim())
  if (s.durationMode === 'rate_based') line.quantity = cleaned || null
  else if (s.durationMode === 'manual_duration') line.manualDurationDays = cleaned ? Number(cleaned) : null
  line.overrideMode = 'value'
}

// Excel modal state
const excelOpen = ref(false)
const excelWorking = ref(false)
const excelError = ref('')
const staleTemplate = ref(false)
const excelFilename = ref('')
const excelPreview = ref<CatalogBoqPreview>()

function openExcel() {
  excelOpen.value = true
  excelError.value = ''
  staleTemplate.value = false
  excelFilename.value = ''
  excelPreview.value = undefined
}

async function downloadExcel() {
  if (excelWorking.value) return
  excelWorking.value = true
  excelError.value = ''
  staleTemplate.value = false
  try {
    if (editable.value && props.wizard.dirty.value) await props.wizard.save()
    const blob = await catalog.download(d.value.projectId)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `Mehregan-BOQ-${d.value.code || d.value.projectId}.xlsx`
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) {
    if (error instanceof ApiError && error.code === 'STALE_SETUP') props.wizard.stale.value = true
    excelError.value = projectError(error)
  } finally {
    excelWorking.value = false
  }
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !editable.value || excelWorking.value) return
  excelWorking.value = true
  excelError.value = ''
  staleTemplate.value = false
  excelFilename.value = file.name
  excelPreview.value = undefined
  try {
    if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024)
      throw new Error('فایل ‎.xlsx با حجم حداکثر ۵ مگابایت انتخاب کنید.')
    const result = await catalog.upload(d.value.projectId, file)
    props.wizard.checkRevision(result)
    excelPreview.value = result
  } catch (error) {
    if (error instanceof ApiError && error.code === 'STALE_BOQ_TEMPLATE') {
      staleTemplate.value = true
      excelError.value = error.message || 'الگوی متره قدیمی است. الگوی جدید را دوباره دانلود کنید.'
    } else if (error instanceof ApiError && error.code === 'STALE_SETUP') {
      props.wizard.stale.value = true
      excelError.value = projectError(error)
    } else {
      excelError.value = projectError(error)
    }
  } finally {
    excelWorking.value = false
  }
}

function applyExcel() {
  if (!editable.value || !excelPreview.value) return
  applyExcelChanges(d.value, excelPreview.value.changes)
  excelOpen.value = false
}

function formatChangeValue(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return '—'
  return fa(value).replace('.', '٫')
}
</script>

<template>
  <BaseCard class="min-w-0">
    <template #header>
      <span class="flex items-center gap-2">
        <TableProperties :size="18" class="text-primary" />متره و برآورد هوشمند
      </span>
    </template>
    <template #actions>
      <div class="flex flex-wrap items-center gap-2">
        <StatusBadge v-if="unplacedCount" variant="gold">
          {{ fa(unplacedCount) }} فعالیت بدون متره
        </StatusBadge>
        <StatusBadge variant="neutral">{{ fa(d.selections.length) }} فعالیت انتخابی</StatusBadge>
      </div>
    </template>

    <div class="grid min-w-0 grid-cols-1 gap-4">
      <!-- Excel & Advanced Toolbar (Matches Screenshot 2 + Option 3) -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-canvas p-3.5">
        <div class="flex items-center gap-3">
          <FileSpreadsheet class="shrink-0 text-success" :size="24" />
          <div>
            <h3 class="text-sm font-bold">فایل اکسل متره و مدت دستی</h3>
            <p class="mt-0.5 text-xs leading-5 text-muted">
              مقدار هر تیپ برای یک واحد است و خودکار در همه طبقات ضرب می‌شود. برای ورود گروهی از اکسل استفاده کنید.
            </p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <BaseButton variant="outline" data-testid="excel-open" @click="openExcel">
            <FileSpreadsheet :size="15" />اکسل متره و مدت دستی
          </BaseButton>
          <BaseButton
            v-if="d.archetypes.length && floors.length"
            variant="outline"
            @click="openOverrides"
          >
            ویرایش اختصاصی واحدها
          </BaseButton>
          <BaseButton
            v-if="!advancedNodes.length"
            variant="ghost"
            data-testid="advanced-boq-toggle"
            @click="showAdvancedTab = !showAdvancedTab; if (showAdvancedTab) activeTab = 'advanced'"
          >
            <SlidersHorizontal :size="15" />مکان‌های پیشرفته
          </BaseButton>
        </div>
      </div>

      <!-- Option 3 Tabs: کل پروژه | طبقات | تیپ A | تیپ B | مشاعات | مکان‌های پیشرفته -->
      <BaseTabs v-model="activeTab" :tabs="tabs" />

      <div class="flex flex-wrap items-center justify-between gap-3">
        <BaseToggle v-model="onlyActiveInTab">فقط فعالیت‌های فعال این تب</BaseToggle>
        <BaseInput
          v-model="search"
          aria-label="جستجوی فعالیت"
          placeholder="جستجوی کد، فعالیت یا تخصص"
          class="w-full sm:w-64"
        />
      </div>

      <!-- Tab 1: کل پروژه (Site-level & Milestones) -->
      <div v-if="activeTab === 'site'" class="max-h-[65dvh] w-full overflow-auto rounded-lg border">
        <table class="w-full min-w-[600px] text-start text-xs">
          <thead class="bg-canvas text-muted">
            <tr>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-start shadow-[inset_0_-1px_0_var(--color-border)]">فعالیت مادر</th>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]">واحد / نرخ</th>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]">مقدار / مدت در کل پروژه</th>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]">جمع کل پروژه</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-if="!filteredSelections.length">
              <td colspan="4" class="p-6 text-center text-muted">فعالیتی برای نمایش پیدا نشد.</td>
            </tr>
            <tr v-for="s in filteredSelections" :key="s.wbsCode" class="hover:bg-canvas/50">
              <td class="p-3">
                <div class="flex flex-wrap items-center gap-1.5">
                  <Diamond v-if="s.durationMode === 'milestone'" :size="12" class="text-primary" />
                  <strong class="font-medium">{{ s.title }}</strong>
                </div>
                <small class="text-muted"><bdi dir="ltr">{{ fa(s.wbsCode) }}</bdi> • {{ s.specialty }}</small>
              </td>
              <td class="p-3 text-center">
                <template v-if="s.durationMode === 'rate_based'">
                  <div>{{ s.unit }}</div>
                  <small class="text-muted">{{ fa(s.dailyRate ?? '—') }}/روز</small>
                </template>
                <StatusBadge v-else variant="gold">
                  {{ s.durationMode === 'milestone' ? 'نقطه عطف' : 'مدت دستی' }}
                </StatusBadge>
              </td>
              <td class="p-3">
                <div class="mx-auto flex w-40 items-center justify-center gap-2">
                  <input
                    type="checkbox"
                    class="size-4 shrink-0 accent-primary"
                    :disabled="!editable"
                    :data-testid="'toggle-site-' + s.wbsCode"
                    :aria-label="'فعال‌سازی ' + s.title + ' در کل پروژه'"
                    :checked="!!getNodeLine(root.id, s.wbsCode)"
                    @change="toggleNodeActivity(root.id, s, ($event.target as HTMLInputElement).checked)"
                  />
                  <template v-if="getNodeLine(root.id, s.wbsCode)">
                    <StatusBadge v-if="s.durationMode === 'milestone'" variant="gold">۰ روز</StatusBadge>
                    <input
                      v-else
                      type="text"
                      dir="ltr"
                      :inputmode="s.durationMode === 'rate_based' ? 'decimal' : 'numeric'"
                      :disabled="!editable"
                      :data-testid="'site-input-' + s.wbsCode"
                      :aria-label="(s.durationMode === 'rate_based' ? 'مقدار ' : 'مدت ') + s.title"
                      :value="
                        s.durationMode === 'rate_based'
                          ? (getNodeLine(root.id, s.wbsCode)?.quantity ?? '')
                          : (getNodeLine(root.id, s.wbsCode)?.manualDurationDays ?? '')
                      "
                      :placeholder="s.durationMode === 'rate_based' ? 'مقدار' : 'روز'"
                      class="w-28 rounded-md border bg-card px-2 py-1.5 text-center text-sm text-ink"
                      @input="setNodeValue(root.id, s, ($event.target as HTMLInputElement).value)"
                    />
                  </template>
                  <span v-else class="text-muted">—</span>
                </div>
              </td>
              <td class="p-3 text-center font-bold text-primary">{{ formatTotal(s) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Tab 2: طبقات (Floor-level matrix) -->
      <div v-else-if="activeTab === 'floors'" class="max-h-[65dvh] w-full overflow-auto rounded-lg border">
        <table class="w-full min-w-[640px] text-start text-xs">
          <thead class="bg-canvas text-muted">
            <tr>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-start shadow-[inset_0_-1px_0_var(--color-border)]">فعالیت مادر</th>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]">واحد</th>
              <th
                v-for="f in floors"
                :key="f.id"
                class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]"
              >
                {{ f.name }}
              </th>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]">جمع کل پروژه</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-if="!filteredSelections.length">
              <td :colspan="floors.length + 3" class="p-6 text-center text-muted">فعالیتی برای نمایش پیدا نشد.</td>
            </tr>
            <tr v-for="s in filteredSelections" :key="s.wbsCode" class="hover:bg-canvas/50">
              <td class="p-3">
                <div class="flex flex-wrap items-center gap-1.5">
                  <strong class="font-medium">{{ s.title }}</strong>
                  <button
                    v-if="editable && floors.length > 1 && getNodeLine(floors[0]!.id, s.wbsCode)"
                    type="button"
                    class="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary hover:bg-primary/20"
                    title="کپی مقدار طبقه اول برای همه طبقات"
                    @click="copyFirstFloorToAll(s)"
                  >
                    <CopyCheck :size="12" />اعمال به همه طبقات
                  </button>
                </div>
                <small class="text-muted">
                  <bdi dir="ltr">{{ fa(s.wbsCode) }}</bdi> • {{ s.specialty }}
                  <template v-if="s.durationMode === 'rate_based'"> · {{ fa(s.dailyRate ?? '—') }}/روز</template>
                </small>
              </td>
              <td class="p-3 text-center">{{ s.unit }}</td>
              <td v-for="f in floors" :key="f.id" class="p-2.5">
                <div class="mx-auto flex w-32 items-center justify-center gap-1.5">
                  <input
                    type="checkbox"
                    class="size-4 shrink-0 accent-primary"
                    :disabled="!editable"
                    :data-testid="`toggle-floor-${f.id}-${s.wbsCode}`"
                    :aria-label="`انتخاب ${s.title} در ${f.name}`"
                    :checked="!!getNodeLine(f.id, s.wbsCode)"
                    @change="toggleNodeActivity(f.id, s, ($event.target as HTMLInputElement).checked)"
                  />
                  <template v-if="getNodeLine(f.id, s.wbsCode)">
                    <StatusBadge v-if="s.durationMode === 'milestone'" variant="gold">۰ روز</StatusBadge>
                    <input
                      v-else
                      type="text"
                      dir="ltr"
                      :inputmode="s.durationMode === 'rate_based' ? 'decimal' : 'numeric'"
                      :disabled="!editable"
                      :data-testid="`floor-input-${f.id}-${s.wbsCode}`"
                      :aria-label="`${s.title} در ${f.name}`"
                      :value="
                        s.durationMode === 'rate_based'
                          ? (getNodeLine(f.id, s.wbsCode)?.quantity ?? '')
                          : (getNodeLine(f.id, s.wbsCode)?.manualDurationDays ?? '')
                      "
                      :placeholder="s.durationMode === 'rate_based' ? 'مقدار' : 'روز'"
                      class="w-24 rounded-md border bg-card px-2 py-1 text-center text-sm text-ink"
                      @input="setNodeValue(f.id, s, ($event.target as HTMLInputElement).value)"
                    />
                  </template>
                  <span v-else class="text-muted">—</span>
                </div>
              </td>
              <td class="p-3 text-center font-bold text-primary">{{ formatTotal(s) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Tab 3+: Unit Type Space Matrix (تیپ A / تیپ B / مشاعات — Exact Screenshot 2 UX!) -->
      <div v-else-if="activeArchetype" class="max-h-[65dvh] w-full overflow-auto rounded-lg border">
        <table class="w-full min-w-[600px] text-start text-xs">
          <thead class="bg-canvas text-muted">
            <tr>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-start shadow-[inset_0_-1px_0_var(--color-border)]">فعالیت مادر</th>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]">واحد</th>
              <th
                v-for="sp in activeArchetype.spaces"
                :key="sp.id"
                class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]"
              >
                {{ sp.name }}
              </th>
              <th class="sticky top-0 z-10 bg-canvas p-3 text-center shadow-[inset_0_-1px_0_var(--color-border)]">جمع کل پروژه</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-if="!filteredSelections.length">
              <td :colspan="activeArchetype.spaces.length + 3" class="p-6 text-center text-muted">
                فعالیتی برای نمایش پیدا نشد.
              </td>
            </tr>
            <tr v-for="s in filteredSelections" :key="s.wbsCode" class="hover:bg-canvas/50">
              <td class="p-3">
                <p class="font-medium">{{ s.title }}</p>
                <small class="text-muted">
                  <bdi dir="ltr">{{ fa(s.wbsCode) }}</bdi> • {{ s.specialty }}
                  <template v-if="s.durationMode === 'rate_based'"> · {{ fa(s.dailyRate ?? '—') }}/روز</template>
                </small>
              </td>
              <td class="p-3 text-center">{{ s.unit }}</td>
              <td v-for="sp in activeArchetype.spaces" :key="sp.id" class="p-2.5">
                <div class="mx-auto flex w-32 items-center justify-center gap-1.5">
                  <input
                    type="checkbox"
                    class="size-4 shrink-0 accent-primary"
                    :disabled="!editable"
                    :data-testid="`toggle-space-${sp.id}-${s.wbsCode}`"
                    :aria-label="`انتخاب ${s.title} در ${sp.name}`"
                    :checked="!!getSpaceAmount(sp, s.wbsCode)"
                    @change="toggleSpaceActivity(activeArchetype, sp, s, ($event.target as HTMLInputElement).checked)"
                  />
                  <template v-if="getSpaceAmount(sp, s.wbsCode)">
                    <StatusBadge v-if="s.durationMode === 'milestone'" variant="gold">۰ روز</StatusBadge>
                    <input
                      v-else
                      type="text"
                      dir="ltr"
                      :inputmode="s.durationMode === 'rate_based' ? 'decimal' : 'numeric'"
                      :disabled="!editable"
                      :data-testid="`space-input-${sp.id}-${s.wbsCode}`"
                      :aria-label="`${s.title} در ${sp.name}`"
                      :value="
                        s.durationMode === 'rate_based'
                          ? (getSpaceAmount(sp, s.wbsCode)?.quantity ?? '')
                          : (getSpaceAmount(sp, s.wbsCode)?.manualDurationDays ?? '')
                      "
                      :placeholder="s.durationMode === 'rate_based' ? 'مقدار' : 'روز'"
                      class="w-24 rounded-md border bg-card px-2 py-1 text-center text-sm text-ink"
                      @input="setSpaceValue(activeArchetype, sp, s, ($event.target as HTMLInputElement).value)"
                    />
                  </template>
                  <span v-else class="text-muted">—</span>
                </div>
              </td>
              <td class="p-3 text-center font-bold text-primary">{{ formatTotal(s) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Optional Tab: مکان‌های پیشرفته (Option 3: Block / Riser / Facade / Zone / Custom Space) -->
      <div v-else-if="activeTab === 'advanced'" class="grid min-w-0 gap-4">
        <div
          v-if="!advancedNodes.length"
          class="rounded-lg border border-dashed bg-canvas p-5 text-center text-xs leading-6 text-muted"
        >
          هنوز مکان پیشرفته‌ای (بلوک، رایزر، نما یا زون) در مرحله ۱ اضافه نشده است.
          برای افزودن رایزر یا زون به مرحله ۱ (بخش «تنظیمات مکانی پیشرفته») برگردید.
        </div>
        <template v-else>
          <div
            v-if="editable"
            class="grid grid-cols-1 items-end gap-2 rounded-lg bg-canvas p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_auto]"
          >
            <label class="grid min-w-0 gap-1 text-xs text-muted">
              فعالیت
              <select v-model="advAddCode" data-testid="adv-add-code" class="w-full rounded-md border bg-card px-2 py-2 text-sm text-ink">
                <option value="">انتخاب فعالیت…</option>
                <option v-for="s in d.selections" :key="s.wbsCode" :value="s.wbsCode">
                  {{ fa(s.wbsCode) }} · {{ s.title }}
                </option>
              </select>
            </label>
            <label class="grid min-w-0 gap-1 text-xs text-muted">
              مکان پیشرفته
              <select v-model="advAddNodeId" data-testid="adv-add-place" class="w-full rounded-md border bg-card px-2 py-2 text-sm text-ink">
                <option value="">انتخاب مکان…</option>
                <option v-for="n in advancedNodes" :key="n.id" :value="n.id">
                  {{ n.name }} ({{ kinds[n.nodeKind] }})
                </option>
              </select>
            </label>
            <BaseButton variant="outline" data-testid="adv-add-btn" @click="addAdvancedLine">
              <Plus :size="15" />افزودن ردیف
            </BaseButton>
          </div>

          <div v-if="advLines.length" class="divide-y rounded-lg border">
            <div
              v-for="line in advLines"
              :key="lineKey(line)"
              class="grid grid-cols-1 items-center gap-3 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_8rem_auto]"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  <bdi dir="ltr" class="text-xs text-muted">{{ fa(line.wbsCode) }}</bdi>
                  <span>{{ selectionMap.get(line.wbsCode)?.title }}</span>
                  <StatusBadge v-if="line.lotIndex > 1">بخش {{ fa(line.lotIndex) }}</StatusBadge>
                </div>
                <p class="text-xs text-muted">
                  {{ nodeNames.get(line.lbsNodeId) ?? line.lbsNodeId }}
                </p>
              </div>
              <span class="text-xs text-muted">{{ selectionMap.get(line.wbsCode)?.unit }}</span>
              <template v-if="selectionMap.get(line.wbsCode)?.durationMode === 'milestone'">
                <StatusBadge variant="gold">نقطه عطف · ۰ روز</StatusBadge>
              </template>
              <input
                v-else
                type="text"
                dir="ltr"
                :inputmode="selectionMap.get(line.wbsCode)?.durationMode === 'rate_based' ? 'decimal' : 'numeric'"
                :disabled="!editable"
                :data-testid="'adv-input-' + line.wbsCode"
                :value="
                  selectionMap.get(line.wbsCode)?.durationMode === 'rate_based'
                    ? (line.quantity ?? '')
                    : (line.manualDurationDays ?? '')
                "
                :placeholder="selectionMap.get(line.wbsCode)?.durationMode === 'rate_based' ? 'مقدار' : 'روز'"
                class="w-full rounded-md border bg-card px-2.5 py-1.5 text-center text-sm text-ink"
                @input="
                  selectionMap.get(line.wbsCode)?.durationMode === 'rate_based'
                    ? (line.quantity = latinDigits(($event.target as HTMLInputElement).value.trim()) || null)
                    : (line.manualDurationDays = latinDigits(($event.target as HTMLInputElement).value.trim())
                        ? Number(latinDigits(($event.target as HTMLInputElement).value.trim()))
                        : null)
                "
              />
              <button
                v-if="editable"
                type="button"
                class="justify-self-end rounded p-1.5 text-danger hover:bg-canvas"
                aria-label="حذف ردیف"
                @click="removeBoqLine(line)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
          <p v-else class="py-3 text-center text-xs text-muted">
            ردیفی برای مکان‌های پیشرفته ثبت نشده است.
          </p>
        </template>
      </div>
    </div>

    <!-- Per-Unit Overrides Modal -->
    <BaseModal v-model="overridesOpen" title="پیش‌نمایش و ویرایش اختصاصی واحدها" class="!w-[min(94vw,860px)]">
      <div class="grid min-w-0 gap-3">
        <p class="text-xs leading-6 text-muted">
          مقادیر زیر از تیپ‌ها به هر واحد بسط داده شده‌اند. می‌توانید مقدار یک واحد خاص را بازنویسی کنید، آن را از اجرا حذف کنید، یا به مقدار تیپ برگردانید.
        </p>
        <p v-if="!unitLines.length" class="py-4 text-center text-xs text-muted">
          ردیف بسط‌یافته‌ای از تیپ‌ها ثبت نشده است.
        </p>
        <div v-else class="max-h-[55dvh] divide-y overflow-auto rounded-lg border">
          <div
            v-for="line in unitLines"
            :key="lineKey(line)"
            class="grid grid-cols-1 items-center gap-2 p-2.5 text-xs sm:grid-cols-[minmax(0,2fr)_8rem_auto]"
            :class="{ 'opacity-60': line.overrideMode === 'exclude' }"
          >
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5 font-medium">
                <span>{{ selectionMap.get(line.wbsCode)?.title }}</span>
                <StatusBadge v-if="line.overrideMode === 'inherit'" variant="neutral">از تیپ</StatusBadge>
                <StatusBadge v-else-if="line.overrideMode === 'value'" variant="gold">بازنویسی</StatusBadge>
                <StatusBadge v-else variant="danger">حذف از اجرا</StatusBadge>
              </div>
              <div class="text-muted">{{ nodeNames.get(line.lbsNodeId) ?? line.lbsNodeId }}</div>
            </div>
            <input
              v-if="selectionMap.get(line.wbsCode) && selectionMap.get(line.wbsCode)?.durationMode !== 'milestone'"
              type="text"
              dir="ltr"
              :disabled="!editable || line.overrideMode === 'exclude'"
              :value="
                selectionMap.get(line.wbsCode)?.durationMode === 'rate_based'
                  ? (line.quantity ?? '')
                  : (line.manualDurationDays ?? '')
              "
              class="w-full rounded border bg-card px-2 py-1 text-center text-sm"
              @input="setOverrideInput(line, selectionMap.get(line.wbsCode)!, ($event.target as HTMLInputElement).value)"
            />
            <span v-else class="text-center text-muted">۰ روز</span>
            <div v-if="editable" class="flex items-center justify-end gap-1">
              <button
                v-if="line.overrideMode !== 'inherit'"
                type="button"
                class="rounded p-1.5 text-primary hover:bg-canvas"
                title="بازگشت به مقدار تیپ"
                @click="line.overrideMode = 'inherit'"
              >
                <RotateCcw :size="14" />
              </button>
              <button
                v-if="line.overrideMode !== 'exclude'"
                type="button"
                class="rounded p-1.5 text-danger hover:bg-canvas"
                title="عدم اجرا در این واحد"
                @click="line.overrideMode = 'exclude'"
              >
                <Trash2 :size="14" />
              </button>
            </div>
          </div>
        </div>
        <div class="flex justify-end border-t pt-3">
          <BaseButton variant="ghost" @click="overridesOpen = false">بستن</BaseButton>
        </div>
      </div>
    </BaseModal>

    <!-- Excel Download / Upload Modal -->
    <BaseModal v-model="excelOpen" title="اکسل متره و مدت دستی" class="!w-[min(94vw,760px)]">
      <div class="grid min-w-0 gap-4">
        <p class="text-xs leading-6 text-muted">
          هر تب مرحله متره (کل پروژه، طبقات، تیپ‌ها و مکان‌های پیشرفته) یک برگه مجزا در پایین فایل اکسل دارد.
          مقادیر هر فضا یا طبقه را در ستون خودش وارد کنید؛ سلول خالی بدون تغییر می‌ماند و عدد صفر مقدار را پاک می‌کند.
        </p>

        <div class="flex flex-wrap items-center gap-3">
          <BaseButton variant="outline" data-testid="excel-download" :disabled="excelWorking" @click="downloadExcel">
            <FileDown :size="16" />دانلود فایل اکسل متره
          </BaseButton>
          <label v-if="editable" class="relative">
            <input
              type="file"
              accept=".xlsx"
              class="peer sr-only"
              data-testid="excel-file"
              :disabled="excelWorking"
              aria-label="بارگذاری فایل اکسل متره"
              @change="onFileChange"
            />
            <span
              class="flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-card peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
            >
              <FileUp :size="16" />بارگذاری فایل اکسل متره
            </span>
          </label>
        </div>

        <p v-if="excelWorking" role="status" class="text-xs text-muted">در حال پردازش فایل اکسل…</p>

        <div
          v-if="excelError"
          role="alert"
          class="rounded-lg border border-danger/40 bg-danger/5 p-3 text-xs leading-6 text-danger"
        >
          <p class="font-medium">{{ excelError }}</p>
          <p v-if="staleTemplate" class="mt-1">
            انتخاب‌ها یا ساختار مکان‌ها تغییر کرده‌اند. فایل الگو را دوباره دانلود و تکمیل کنید.
          </p>
        </div>

        <div v-if="excelPreview" class="grid min-w-0 gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <strong class="text-primary">{{ fa(excelPreview.changes.length) }} تغییر شناسایی شد</strong>
            <span v-if="excelFilename" class="truncate text-muted">{{ excelFilename }}</span>
          </div>
          <p v-if="!excelPreview.changes.length" class="rounded-lg bg-canvas p-3 text-xs text-muted">
            تغییری نسبت به مقادیر فعلی ثبت نشده است.
          </p>
          <div v-else class="max-h-64 overflow-auto rounded-lg border">
            <table class="w-full text-start text-xs">
              <thead class="bg-canvas text-muted">
                <tr>
                  <th class="sticky top-0 z-10 bg-canvas p-2 text-start shadow-[inset_0_-1px_0_var(--color-border)]">فعالیت / مکان</th>
                  <th class="sticky top-0 z-10 bg-canvas p-2 text-center shadow-[inset_0_-1px_0_var(--color-border)]">قبلی</th>
                  <th class="sticky top-0 z-10 bg-canvas p-2 text-center shadow-[inset_0_-1px_0_var(--color-border)]">جدید</th>
                  <th class="sticky top-0 z-10 bg-canvas p-2 text-center shadow-[inset_0_-1px_0_var(--color-border)]">تغییر</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                <tr v-for="(c, i) in excelPreview.changes" :key="i">
                  <td class="p-2">
                    <div class="font-medium">
                      <bdi dir="ltr" class="me-1 text-muted">{{ fa(c.wbsCode) }}</bdi>
                      {{ selectionMap.get(c.wbsCode)?.title }}
                    </div>
                    <div class="text-[11px] text-muted">{{ c.targetLabel ?? nodeNames.get(c.lbsNodeId) ?? c.lbsNodeId }}</div>
                  </td>
                  <td dir="ltr" class="p-2 text-center text-muted">
                    {{ formatChangeValue(c.previous) }}
                  </td>
                  <td dir="ltr" class="p-2 text-center font-medium">
                    {{
                      c.overrideMode === 'exclude'
                        ? 'پاک کردن'
                        : selectionMap.get(c.wbsCode)?.durationMode === 'milestone'
                          ? '✓'
                          : formatChangeValue(c.quantity ?? c.manualDurationDays)
                    }}
                  </td>
                  <td dir="ltr" class="p-2 text-center font-bold text-primary">
                    {{ formatChangeValue(c.delta) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="flex flex-wrap justify-end gap-2 border-t pt-3">
          <BaseButton variant="ghost" @click="excelOpen = false">بستن</BaseButton>
          <BaseButton
            v-if="editable && excelPreview"
            data-testid="excel-apply"
            :disabled="excelWorking || !excelPreview.changes.length"
            @click="applyExcel"
          >
            اعمال تغییرات در پیش‌نویس
          </BaseButton>
        </div>
      </div>
    </BaseModal>
  </BaseCard>
</template>
