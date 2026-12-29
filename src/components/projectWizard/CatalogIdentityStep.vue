<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers3,
  MapPin,
  Plus,
  Shapes,
  SlidersHorizontal,
  Split,
  Trash2,
} from 'lucide-vue-next'
import type { CatalogWizard } from '../../composables/useCatalogWizard'
import {
  addFloorToGroup,
  expandNodes,
  floorNodes,
  groupTypeCount,
  isAdvancedNode,
  kinds,
  kindsBelow,
  location,
  locationTree,
  reconcileLocations,
  removeFloorFromGroup,
  setGroupTypeCount,
  splitFloorGroup,
  syncFloorGroups,
} from '../../engines/catalogLbs'
import type { Archetype, CatalogFloorGroup, LbsKind, LbsNode, LbsRelation } from '../../types/catalog'
import { spaceTypes } from '../../types/wbs'
import { uuid } from '../../utils/crypto'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseModal from '../ui/BaseModal.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseTabs from '../ui/BaseTabs.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const props = defineProps<{ wizard: CatalogWizard; isExisting: boolean }>()
const d = computed(() => props.wizard.workspace.value!)
const editable = props.wizard.editable
const identity = props.wizard.identity
const releases = props.wizard.releases

// Unit types (Archetypes)
const selectedTypeId = ref('')
watch(
  () => d.value.archetypes.map((t) => t.id),
  (ids) => {
    if (!ids.includes(selectedTypeId.value)) selectedTypeId.value = ids[0] ?? ''
  },
  { immediate: true },
)
const activeType = computed(() => d.value.archetypes.find((t) => t.id === selectedTypeId.value))
const typeTabs = computed(() =>
  d.value.archetypes.map((t) => ({ label: t.name || 'بدون نام', value: t.id })),
)

const newSpaceKind = ref<string>('اتاق‌خواب')
const spaceKindOptions = [...spaceTypes, 'سایر'].map((value) => ({ value, label: value }))
const copyingType = ref(false)
const copySourceId = ref('')

function openCopyType() {
  copySourceId.value = selectedTypeId.value || d.value.archetypes[0]?.id || ''
  copyingType.value = true
}

function addUnitType(mode: 'private' | 'common' | 'copy') {
  if (!editable.value) return
  let next: Archetype
  if (mode === 'copy') {
    const src = d.value.archetypes.find((t) => t.id === copySourceId.value)
    if (!src) return
    next = {
      id: uuid(),
      name: src.name + ' (کپی)',
      kind: src.kind ?? 'private',
      area: src.area ?? 0,
      boq: src.boq.map((l) => ({ ...l })),
      spaces: src.spaces.map((s) => ({
        id: uuid(),
        code: s.code,
        name: s.name,
        boq: s.boq.map((l) => ({ ...l })),
      })),
    }
    copyingType.value = false
  } else {
    const privateCount = d.value.archetypes.filter((t) => (t.kind ?? 'private') === 'private').length
    const baseName =
      mode === 'common' ? 'مشاعات' : 'تیپ ' + String.fromCharCode(65 + (privateCount % 26))
    let name = baseName
    for (let i = 2; d.value.archetypes.some((t) => t.name === name); i++) name = baseName + ' ' + fa(i)
    next = {
      id: uuid(),
      name,
      kind: mode,
      area: 0,
      boq: [],
      spaces: [
        {
          id: uuid(),
          code: 'room-1',
          name: mode === 'common' ? 'راه‌پله و مشاعات' : 'پذیرایی ۱',
          boq: [],
        },
      ],
    }
  }
  d.value.archetypes.push(next)
  selectedTypeId.value = next.id
}

function removeActiveType() {
  if (!editable.value || !activeType.value || d.value.archetypes.length <= 1) return
  if (!window.confirm('این تیپ، واحدها و مقادیر متره آن حذف شوند؟')) return
  const removed = activeType.value.id
  d.value.archetypes = d.value.archetypes.filter((t) => t.id !== removed)
  d.value.lbsNodes = d.value.lbsNodes.filter((n) => n.archetypeId !== removed)
  reconcileLocations(d.value)
  selectedTypeId.value = d.value.archetypes[0]?.id ?? ''
}

function addSpaceToType() {
  const t = activeType.value
  if (!editable.value || !t) return
  const baseName = newSpaceKind.value === 'سایر' ? 'فضای جدید' : newSpaceKind.value
  const sameCount = t.spaces.filter((s) => s.name.startsWith(baseName)).length
  const name = sameCount > 0 ? `${baseName} ${fa(sameCount + 1)}` : baseName
  t.spaces.push({ id: uuid(), code: 'room-' + (t.spaces.length + 1), name, boq: [] })
}

function duplicateSpace(index: number) {
  const t = activeType.value
  const src = t?.spaces[index]
  if (!editable.value || !t || !src) return
  t.spaces.push({
    id: uuid(),
    code: 'room-' + (t.spaces.length + 1),
    name: src.name + ' (کپی)',
    boq: src.boq.map((l) => ({ ...l })),
  })
}

function moveSpace(index: number, delta: number) {
  const t = activeType.value
  if (!editable.value || !t) return
  const next = index + delta
  if (next < 0 || next >= t.spaces.length) return
  const [item] = t.spaces.splice(index, 1)
  t.spaces.splice(next, 0, item!)
}

function removeSpace(spaceId: string) {
  const t = activeType.value
  if (!editable.value || !t || t.spaces.length <= 1) return
  const space = t.spaces.find((s) => s.id === spaceId)
  if (space?.boq.length && !window.confirm('این فضا و مقادیر متره آن حذف شوند؟')) return
  t.spaces = t.spaces.filter((s) => s.id !== spaceId)
  reconcileLocations(d.value)
}

// Floor matrix
const floorGroups = computed(() => syncFloorGroups(d.value))
const floorById = computed(() => new Map(floorNodes(d.value).map((f) => [f.id, f])))

function removeFloor(group: CatalogFloorGroup, floorId: string) {
  if (!editable.value) return
  if (!window.confirm('این طبقه و واحدهای آن از پیش‌نویس حذف شوند؟')) return
  removeFloorFromGroup(d.value, group, floorId)
}

// Optional Advanced LBS (Option 3)
const advancedNodes = computed(() => d.value.lbsNodes.filter(isAdvancedNode))
const showAdvanced = ref(false)
watch(
  () => advancedNodes.value.length + d.value.lbsRelations.length,
  (count) => {
    if (count > 0) showAdvanced.value = true
  },
  { immediate: true },
)

const allNodes = computed(() => locationTree(expandNodes(d.value.lbsNodes, d.value.archetypes)))
const nodeOptions = computed(() => allNodes.value.map((n) => ({ value: n.id, label: n.name })))
const parentChoices = computed(() => allNodes.value.filter((n) => n.level < 6))
const advParentId = ref('')
const advKind = ref<LbsKind>('block')
const advName = ref('')
const advParent = computed(() => parentChoices.value.find((n) => n.id === advParentId.value))
const advKinds = computed(() => (advParent.value ? kindsBelow(advParent.value) : []))
watch(
  parentChoices,
  (items) => {
    if (!items.some((n) => n.id === advParentId.value)) advParentId.value = items[0]?.id ?? ''
  },
  { immediate: true },
)
watch(advKinds, (items) => {
  if (items.length && !items.includes(advKind.value)) advKind.value = items[0]!
})

const linkFrom = ref('')
const linkTo = ref('')
const linkType = ref<LbsRelation['relationType']>('SERVES')
const linkOptions = [
  { value: 'SERVES', label: 'خدمت‌رسانی · SERVES' },
  { value: 'ENCLOSES', label: 'دربرگیری · ENCLOSES' },
  { value: 'PREV_LEVEL', label: 'سطح قبل · PREV_LEVEL' },
]
const canAddLink = computed(
  () =>
    !!linkFrom.value &&
    !!linkTo.value &&
    linkFrom.value !== linkTo.value &&
    [linkFrom.value, linkTo.value].every((id) => allNodes.value.some((n) => n.id === id)) &&
    !d.value.lbsRelations.some(
      (r) => r.fromNodeId === linkFrom.value && r.toNodeId === linkTo.value && r.relationType === linkType.value,
    ),
)

function nodeName(id: string) {
  return allNodes.value.find((n) => n.id === id)?.name ?? id
}

function addAdvancedNode() {
  if (!editable.value || !advParent.value || !advName.value.trim()) return
  const order = Math.max(0, ...d.value.lbsNodes.map((n) => n.sortOrder)) + 1
  const created = location(advKind.value, advName.value, advParent.value, order)
  d.value.lbsNodes.push(created)
  if (created.nodeKind === 'floor') syncFloorGroups(d.value)
  advName.value = ''
}

function removeAdvancedNode(node: LbsNode) {
  if (!editable.value) return
  if (!window.confirm('این مکان، زیرمجموعه‌ها، پیوندها و متره‌های وابسته حذف شوند؟')) return
  d.value.lbsNodes = d.value.lbsNodes.filter((n) => n.id !== node.id)
  reconcileLocations(d.value)
}

function addLink() {
  if (editable.value && canAddLink.value) {
    d.value.lbsRelations.push({
      fromNodeId: linkFrom.value,
      toNodeId: linkTo.value,
      relationType: linkType.value,
    })
  }
}
</script>

<template>
  <div class="grid min-w-0 grid-cols-1 gap-5">
    <BaseCard class="min-w-0">
      <template #header>
        <span class="flex items-center gap-2"><Building2 :size="18" class="text-primary" />مشخصات پروژه</span>
      </template>
      <fieldset :disabled="!editable || isExisting" class="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <BaseInput v-model="identity.name" label="نام پروژه" placeholder="مثلاً: برج مسکونی مهرگان ۳" maxlength="512" />
        <BaseInput v-model="identity.code" label="کد پروژه" dir="auto" placeholder="PRJ-01" maxlength="512" />
        <BaseInput v-model="identity.startDate" label="تاریخ شروع (شمسی)" dir="ltr" placeholder="۱۴۰۵/۰۱/۲۶" />
        <BaseSelect
          v-model="identity.catalogReleaseVersion"
          label="نسخه بانک مادر"
          :options="
            isExisting
              ? [{ value: d.catalogReleaseVersion, label: d.catalogReleaseVersion }]
              : releases.map((r) => ({ value: r.version, label: r.version }))
          "
        />
        <BaseInput
          v-model="identity.location"
          class="sm:col-span-1 lg:col-span-2"
          label="موقعیت پروژه"
          placeholder="استان، شهر و نشانی"
          maxlength="512"
        />
        <BaseInput
          v-model="identity.description"
          class="sm:col-span-1 lg:col-span-2"
          label="توضیحات"
          placeholder="شرح کوتاه پروژه"
          maxlength="512"
        />
      </fieldset>
      <p v-if="isExisting" class="mt-3 text-xs text-muted">
        مشخصات اولیه و نسخه بانک هنگام ایجاد پروژه قفل شده‌اند؛ طبقات، تیپ‌ها و فضاها همچنان قابل ویرایش هستند.
      </p>
    </BaseCard>

    <div class="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <!-- Unit Types & Spaces -->
      <BaseCard class="min-w-0">
        <template #header>
          <span class="flex items-center gap-2"><Shapes :size="18" class="text-primary" />تیپ واحدها و فضاها</span>
        </template>
        <template #actions>
          <span class="text-xs font-normal text-muted">{{ fa(typeTabs.length) }} تیپ</span>
        </template>

        <BaseTabs v-if="typeTabs.length" v-model="selectedTypeId" :tabs="typeTabs" />

        <div v-if="editable" class="mt-4 flex flex-wrap gap-2">
          <BaseButton variant="outline" @click="addUnitType('private')"><Plus :size="15" />تیپ جدید</BaseButton>
          <BaseButton variant="outline" @click="addUnitType('common')">افزودن مشاعات</BaseButton>
          <BaseButton v-if="d.archetypes.length" variant="ghost" @click="openCopyType">
            <Copy :size="15" />کپی از تیپ دیگر
          </BaseButton>
        </div>

        <BaseModal v-model="copyingType" title="کپی از تیپ دیگر">
          <div class="grid gap-3">
            <BaseSelect v-model="copySourceId" label="تیپ مبدأ" :options="typeTabs" />
            <p class="text-xs leading-6 text-muted">
              فضاها و مقادیر پایه تیپ مبدأ در تیپ جدید کپی می‌شوند.
            </p>
            <BaseButton :disabled="!editable || !copySourceId" @click="addUnitType('copy')">ایجاد کپی</BaseButton>
          </div>
        </BaseModal>

        <fieldset v-if="activeType" :key="activeType.id" :disabled="!editable" class="mt-4 grid min-w-0 gap-4">
          <div class="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
            <BaseInput v-model="activeType.name" label="نام تیپ" />
            <div class="grid gap-1 text-xs">
              <span class="text-muted">مساحت (مترمربع)</span>
              <BaseNumber
                :model-value="activeType.area ?? 0"
                label="مساحت تیپ"
                blank-zero
                @update:model-value="activeType.area = $event"
              />
            </div>
          </div>

          <h3 class="border-t pt-4 text-sm font-bold">تعریف و شماره‌گذاری فضاهای این تیپ</h3>
          <div class="grid gap-3 sm:grid-cols-2">
            <div
              v-for="(space, i) in activeType.spaces"
              :key="space.id"
              class="grid min-w-0 gap-2 rounded-lg border bg-canvas p-3"
            >
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs text-muted">فضای {{ fa(i + 1) }}</span>
                <div v-if="editable" class="flex items-center">
                  <BaseButton
                    variant="ghost"
                    class="!p-1"
                    :disabled="i === 0"
                    :aria-label="'بالا بردن ' + space.name"
                    @click="moveSpace(i, -1)"
                  >
                    <ArrowUp :size="15" />
                  </BaseButton>
                  <BaseButton
                    variant="ghost"
                    class="!p-1"
                    :disabled="i + 1 === activeType.spaces.length"
                    :aria-label="'پایین بردن ' + space.name"
                    @click="moveSpace(i, 1)"
                  >
                    <ArrowDown :size="15" />
                  </BaseButton>
                  <BaseButton
                    variant="ghost"
                    class="!p-1"
                    :aria-label="'کپی فضای ' + space.name"
                    @click="duplicateSpace(i)"
                  >
                    <Copy :size="15" />
                  </BaseButton>
                  <BaseButton
                    v-if="activeType.spaces.length > 1"
                    variant="ghost"
                    class="!p-1 text-danger"
                    :aria-label="'حذف فضای ' + space.name"
                    @click="removeSpace(space.id)"
                  >
                    <Trash2 :size="14" />
                  </BaseButton>
                </div>
              </div>
              <BaseInput v-model="space.name" placeholder="نام فضا" :aria-label="'نام فضای ' + fa(i + 1)" />
            </div>
          </div>

          <div v-if="editable" class="flex flex-wrap items-center gap-2">
            <BaseSelect v-model="newSpaceKind" aria-label="نوع فضا" :options="spaceKindOptions" />
            <BaseButton variant="outline" @click="addSpaceToType"><Plus :size="16" />افزودن فضا</BaseButton>
            <BaseButton
              v-if="d.archetypes.length > 1"
              variant="ghost"
              class="ms-auto text-danger"
              @click="removeActiveType"
            >
              حذف تیپ
            </BaseButton>
          </div>
        </fieldset>
      </BaseCard>

      <!-- Floor Matrix -->
      <BaseCard class="min-w-0">
        <template #header>
          <span class="flex items-center gap-2"><Layers3 :size="18" class="text-primary" />ماتریس طبقات و ترکیب تیپ‌ها</span>
        </template>
        <p class="mb-4 text-xs leading-6 text-muted">
          تعداد هر تیپ در یک طبقه را وارد کنید. طبقات همسان، ترکیب مشترک دارند.
        </p>

        <div class="grid gap-3">
          <fieldset
            v-for="(g, gIndex) in floorGroups"
            :key="g.id"
            :disabled="!editable"
            class="grid min-w-0 gap-3 rounded-lg border bg-canvas p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <strong class="text-xs text-primary">
                گروه {{ fa(gIndex + 1) }} • {{ fa(g.floorIds.length) }} طبقه
              </strong>
              <BaseButton
                v-if="g.floorIds.length > 1 && editable"
                variant="ghost"
                class="!p-1 !text-xs"
                @click="splitFloorGroup(d, gIndex)"
              >
                <Split :size="14" />تفکیک طبقات
              </BaseButton>
            </div>

            <div
              v-for="fid in g.floorIds"
              :key="fid"
              class="grid grid-cols-[1fr_auto] items-center gap-1"
            >
              <BaseInput
                v-if="floorById.get(fid)"
                v-model="floorById.get(fid)!.name"
                :aria-label="'نام طبقه ' + floorById.get(fid)!.name"
                placeholder="همکف، طبقه ۱، بام"
              />
              <BaseButton
                v-if="editable"
                variant="ghost"
                :aria-label="'حذف ' + (floorById.get(fid)?.name ?? 'طبقه')"
                @click="removeFloor(g, fid)"
              >
                <Trash2 :size="15" />
              </BaseButton>
            </div>

            <div v-if="d.archetypes.length" class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div v-for="t in d.archetypes" :key="t.id" class="grid gap-1">
                <span class="truncate text-xs">{{ t.name }}</span>
                <BaseNumber
                  :model-value="groupTypeCount(d, g, t.id)"
                  integer
                  :label="'تعداد ' + t.name + ' در گروه ' + fa(gIndex + 1)"
                  @update:model-value="setGroupTypeCount(d, g, t, $event)"
                />
              </div>
            </div>

            <BaseButton
              v-if="editable"
              variant="ghost"
              class="justify-self-start !px-0 !py-1 !text-xs !text-primary"
              @click="addFloorToGroup(d, g)"
            >
              <Plus :size="14" />افزودن طبقه همسان
            </BaseButton>
          </fieldset>

          <BaseButton v-if="editable" variant="outline" class="border-dashed" @click="addFloorToGroup(d)">
            <Plus :size="16" />افزودن طبقه / گروه جدید
          </BaseButton>
        </div>
      </BaseCard>
    </div>

    <!-- Optional Advanced LBS Panel (Option 3) -->
    <BaseCard class="min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="advanced-lbs-toggle"
          class="flex flex-wrap items-center gap-2 text-start font-bold text-ink"
          :aria-expanded="showAdvanced"
          @click="showAdvanced = !showAdvanced"
        >
          <SlidersHorizontal :size="17" class="text-primary" />
          <span>تنظیمات مکانی پیشرفته (بلوک، رایزر، نما، زون و پیوندهای مکانی)</span>
          <StatusBadge variant="neutral">اختیاری</StatusBadge>
          <StatusBadge v-if="advancedNodes.length || d.lbsRelations.length" variant="gold">
            {{ fa(advancedNodes.length) }} مکان · {{ fa(d.lbsRelations.length) }} پیوند
          </StatusBadge>
          <component :is="showAdvanced ? ChevronUp : ChevronDown" :size="16" class="text-muted" />
        </button>
      </div>

      <div v-if="showAdvanced" class="mt-4 grid min-w-0 grid-cols-1 gap-4 border-t pt-4 xl:grid-cols-2">
        <fieldset :disabled="!editable" class="grid min-w-0 gap-3">
          <h3 class="flex items-center gap-2 text-sm font-bold">
            <MapPin :size="16" class="text-primary" />افزودن مکان ویژه یا ساختار LBS
          </h3>
          <div v-if="editable" class="grid grid-cols-1 items-end gap-2 sm:grid-cols-2">
            <BaseSelect
              v-model="advParentId"
              label="مکان والد"
              data-testid="lbs-parent"
              :options="parentChoices.map((n) => ({ value: n.id, label: n.name }))"
            />
            <BaseSelect
              v-model="advKind"
              label="نوع مکان"
              data-testid="lbs-kind"
              :options="advKinds.map((k) => ({ value: k, label: kinds[k] }))"
            />
            <BaseInput
              v-model="advName"
              label="نام مکان"
              data-testid="lbs-name"
              placeholder="مثلاً: بلوک الف، رایزر غربی، کف حمام"
              maxlength="512"
              @keydown.enter.prevent="addAdvancedNode"
            />
            <BaseButton data-testid="lbs-add" :disabled="!advName.trim()" @click="addAdvancedNode">
              <Plus :size="16" />افزودن مکان
            </BaseButton>
          </div>
          <div v-if="advancedNodes.length" class="max-h-56 divide-y overflow-auto rounded-lg border bg-canvas px-3">
            <div v-for="n in advancedNodes" :key="n.id" class="flex flex-wrap items-center gap-2 py-2 text-xs">
              <StatusBadge variant="neutral">{{ kinds[n.nodeKind] }}</StatusBadge>
              <strong class="min-w-0 flex-1 truncate">{{ n.name }}</strong>
              <span class="text-muted">زیر: {{ nodeName(n.parentId ?? '') }}</span>
              <button
                v-if="editable"
                type="button"
                class="p-1 text-danger"
                :aria-label="'حذف ' + n.name"
                @click="removeAdvancedNode(n)"
              >
                <Trash2 :size="14" />
              </button>
            </div>
          </div>
          <p v-else class="text-xs text-muted">
            برای پروژه‌های عادی نیازی به این بخش نیست؛ در صورت داشتن چند بلوک، رایزر تأسیساتی یا زون ویژه از اینجا اضافه کنید.
          </p>
        </fieldset>

        <fieldset :disabled="!editable" class="grid min-w-0 gap-3">
          <h3 class="text-sm font-bold">پیوندهای مکانی (SERVES / ENCLOSES / PREV_LEVEL)</h3>
          <div v-if="editable" class="grid grid-cols-1 items-end gap-2 sm:grid-cols-2">
            <BaseSelect v-model="linkFrom" label="مبدأ" data-testid="link-from" :options="nodeOptions" />
            <BaseSelect v-model="linkTo" label="مقصد" data-testid="link-to" :options="nodeOptions" />
            <BaseSelect v-model="linkType" label="نوع پیوند" data-testid="link-type" :options="linkOptions" />
            <BaseButton data-testid="link-add" :disabled="!canAddLink" @click="addLink">افزودن پیوند</BaseButton>
          </div>
          <div v-if="d.lbsRelations.length" class="grid gap-2">
            <div
              v-for="(r, i) in d.lbsRelations"
              :key="i"
              class="flex flex-wrap items-center gap-2 rounded bg-canvas px-3 py-2 text-xs"
            >
              <span>{{ nodeName(r.fromNodeId) }}</span>
              <bdi dir="ltr" class="font-bold text-primary">{{ r.relationType }}</bdi>
              <span>← {{ nodeName(r.toNodeId) }}</span>
              <button
                v-if="editable"
                type="button"
                class="ms-auto p-1 text-danger"
                aria-label="حذف پیوند"
                @click="d.lbsRelations.splice(i, 1)"
              >
                <Trash2 :size="14" />
              </button>
            </div>
          </div>
        </fieldset>
      </div>
    </BaseCard>
  </div>
</template>
