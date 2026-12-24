import { computed, ref, watch } from 'vue'
import type { MasterWbs } from './useMasterWbs'
import type { MasterWbsDependency, WbsActivity, WbsChapter } from '../types/wbs'
import { saveWbsItem, deleteWbsItem } from '../services/adapters'
import { touches } from '../engines/wbsRules'

interface Draft {
  item: WbsActivity
  links: MasterWbsDependency[]
}

export function useWbsEditor({
  library,
  activities,
  auth,
  access,
  persist,
  failure,
  busy,
  ready,
}: MasterWbs) {
  const draft = ref<Draft>()
  const baseline = ref('')
  const selected = computed(() => draft.value?.item.id)
  const creating = computed(() => !!draft.value && !baseline.value)
  const editable = computed(() => (creating.value ? access.value.create : access.value.update))
  const dirty = computed(() => !!draft.value && JSON.stringify(draft.value) !== baseline.value)
  const confirming = ref(false)
  const removing = ref<WbsActivity | WbsChapter>()
  let pending: (() => void) | undefined
  function load(item?: WbsActivity, fresh = false) {
    failure.value = ''
    const links = library.value.links.filter((l) => item && touches(l, item.id))
    const json = item ? JSON.stringify({ item, links }) : ''
    draft.value = json ? JSON.parse(json) : undefined
    baseline.value = fresh ? '' : json
  }
  function refresh(id = selected.value) {
    load(activities.value.find((i) => i.id === id) ?? activities.value[0])
  }
  watch(
    [library, ready],
    () => {
      if (ready.value && !dirty.value) refresh()
    },
    { immediate: true },
  )
  function guard(action: () => void) {
    if (busy.value) return
    if (!dirty.value) return action()
    pending = action
    confirming.value = true
  }
  function discard() {
    confirming.value = false
    refresh()
    pending?.()
    pending = undefined
  }
  function select(item: WbsActivity) {
    if (selected.value !== item.id) guard(() => load(item))
  }
  async function save() {
    if (!draft.value || !editable.value) return
    const { item, links }: Draft = JSON.parse(JSON.stringify(draft.value))
    if (await persist(() => saveWbsItem(auth.actor, item, links), 'فعالیت ذخیره شد.')) refresh(item.id)
  }
  async function remove() {
    const id = removing.value?.id
    if (!id) return
    if (await persist(() => deleteWbsItem(auth.actor, id), 'حذف شد.')) {
      removing.value = undefined
      refresh()
    }
  }
  return {
    draft,
    selected,
    creating,
    editable,
    dirty,
    confirming,
    removing,
    select,
    guard,
    discard,
    load,
    refresh,
    save,
    remove,
  }
}
