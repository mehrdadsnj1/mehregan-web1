import { computed, ref } from 'vue'
import { applicable, lineKey, mergeBoq, selected, totals, unitCounts } from '../engines/boq'
import { isActivity } from '../engines/wbsRules'
import { searchKey } from '../utils/persian'
import type { WbsActivity } from '../types/wbs'
import type { UnitSpace } from '../types/project'
import type { Wizard } from './useProjectWizard'

export function useProjectBoq({ draft, wbs, editable }: Wizard) {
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
      .filter(
        (item) =>
          searchKey(item.code + item.name + item.specialty).includes(searchKey(search.value)) &&
          unit.value.spaces.some((s) => applicable(unit.value, s, item) || s.wbsItemIds.includes(item.id)),
      ),
  )
  const enabled = (item: WbsActivity) => unit.value.spaces.some((s) => s.wbsItemIds.includes(item.id))
  const available = (space: UnitSpace, item: WbsActivity) => selected(unit.value, space, item)
  function change(space: UnitSpace, item: WbsActivity, value: number) {
    if (!editable.value || !available(space, item)) return
    draft.value.boq = mergeBoq(draft.value.boq, [
      { ...key(space, item), quantity: { value, unit: item.unit } },
    ])
  }
  function toggle(item: WbsActivity) {
    if (!editable.value) return
    const remove = enabled(item)
    const affected = draft.value.boq.filter((l) => l.unitTypeId === unit.value.id && l.wbsItemId === item.id)
    if (remove && affected.length && !window.confirm('مقادیر این فعالیت در تیپ انتخابی حذف شود؟')) return
    for (const s of unit.value.spaces) {
      if (remove) s.wbsItemIds = s.wbsItemIds.filter((id) => id !== item.id)
      else if (applicable(unit.value, s, item)) s.wbsItemIds.push(item.id)
    }
    if (remove) draft.value.boq = draft.value.boq.filter((l) => !affected.includes(l))
  }
  return { active, unit, search, counts, sums, activities, quantity, enabled, available, change, toggle }
}
