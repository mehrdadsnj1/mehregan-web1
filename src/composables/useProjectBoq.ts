import { computed, ref } from 'vue'
import { applicable, mergeBoq, lineKey, selected, spaceLabel, totals, unitCounts } from '../engines/boq'
import { retainOverrides } from '../engines/boqExpansion'
import { isActivity } from '../engines/wbsRules'
import { searchKey } from '../utils/persian'
import type { WbsActivity } from '../types/wbs'
import type { UnitSpace } from '../types/project'
import type { Wizard } from './useProjectWizard'

export function useProjectBoq({ draft, wbs, editable, applyMatrix }: Wizard) {
  const active = ref(draft.value.unitTypes[0]!.id)
  const unit = computed(() => draft.value.unitTypes.find((t) => t.id === active.value)!)
  const search = ref('')
  const counts = computed(() => unitCounts(draft.value))
  const sums = computed(() => totals(draft.value))
  const lines = computed(() => new Map(draft.value.boq.map((line) => [lineKey(line), line.quantity.value])))
  const key = (space: UnitSpace, item: WbsActivity) => ({
    unitTypeId: unit.value.id,
    spaceId: space.id,
    wbsItemId: item.id,
  })
  const quantity = (space: UnitSpace, item: WbsActivity) => lines.value.get(lineKey(key(space, item))) ?? 0
  const activities = computed(() =>
    wbs.value
      .filter(isActivity)
      .filter((item) => searchKey(item.code + item.name + item.specialty).includes(searchKey(search.value))),
  )
  const available = (space: UnitSpace, item: WbsActivity) => selected(unit.value, space, item)
  const suggested = (space: UnitSpace, item: WbsActivity) => applicable(unit.value, space, item)

  function change(space: UnitSpace, item: WbsActivity, value: number) {
    if (!editable.value || !available(space, item)) return
    draft.value.boq = mergeBoq(draft.value.boq, [
      { ...key(space, item), quantity: { value, unit: item.unit } },
    ])
  }
  // An empty input is a transient zero while replacing an existing quantity.
  function finishChange() {
    if (editable.value && draft.value.boqOverrides?.length)
      draft.value.boqOverrides = retainOverrides(draft.value)
  }
  function replace(space: UnitSpace, ids: string[]) {
    const project = draft.value
    const boq = project.boq.filter(
      (l) => l.unitTypeId !== active.value || l.spaceId !== space.id || ids.includes(l.wbsItemId),
    )
    const spaces = unit.value.spaces.map((s) => (s.id === space.id ? { ...s, wbsItemIds: [...ids] } : s))
    const unitTypes = project.unitTypes.map((t) => (t.id === active.value ? { ...t, spaces } : t))
    return applyMatrix(
      { ...project, boq, unitTypes },
      boq.length !== project.boq.length ? 'مقادیر متره و تغییرات اختصاصی فعالیت‌های حذف‌شده پاک شوند؟' : '',
    )
  }
  function toggle(space: UnitSpace, item: WbsActivity, event: Event) {
    const input = event.target as HTMLInputElement
    const ids = space.wbsItemIds
    if (!replace(space, input.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id)))
      input.checked = ids.includes(item.id)
  }
  const sources = computed(() =>
    draft.value.unitTypes.flatMap((t) =>
      t.spaces.map((s) => ({
        value: JSON.stringify([t.id, s.id]),
        label: t.name + ' · ' + spaceLabel(s),
        space: s,
      })),
    ),
  )
  function copy(source: string, target: string) {
    const from = sources.value.find((s) => s.value === source)
    const to = unit.value.spaces.find((s) => s.id === target)
    return !!from && !!to && from.space !== to && replace(to, from.space.wbsItemIds)
  }
  return {
    active,
    unit,
    search,
    counts,
    sums,
    activities,
    quantity,
    available,
    suggested,
    change,
    finishChange,
    toggle,
    sources,
    copy,
  }
}
