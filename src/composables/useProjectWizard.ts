import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { setCount, validateExecution, validateIdentity } from '../engines/projectWizard'
import type { FloorGroup, UnitType } from '../types/project'
import { syncCrews, unitCounts, validateBoq } from '../engines/boq'
import { openSetup } from '../services/projects'
import { useProject } from '../stores/project'
import { useAuth } from '../stores/auth'
import { useUi } from '../stores/ui'
import { projectError, useProjectSchedule } from './useProjectSchedule'

export function useProjectWizard() {
  const auth = useAuth(),
    project = useProject(),
    ui = useUi()
  const session = ref(openSetup(auth.actor))
  const draft = computed(() => session.value.draft)
  const wbs = computed(() => session.value.context.wbs)
  const create = computed(() => session.value.create)
  const step = ref(1),
    failure = ref(''),
    published = ref(false)
  const original = ref(JSON.stringify(draft.value))
  const dirty = computed(() => original.value !== JSON.stringify(draft.value))
  const { preview, busy, mutateAsync } = useProjectSchedule(session)
  const editable = computed(
    () =>
      !busy.value &&
      auth.can('projects.read') &&
      auth.can(create.value ? 'projects.create' : 'projects.update'),
  )
  const summary = computed(() => {
    const counts = unitCounts(draft.value)
    const total = (kind: string) =>
      draft.value.unitTypes.filter((t) => t.kind === kind).reduce((n, t) => n + (counts.get(t.id) ?? 0), 0)
    return {
      floors: draft.value.floorGroups.reduce((n, g) => n + g.floors.length, 0),
      units: total('private'),
      common: total('common'),
    }
  })
  function changeCount(group: FloorGroup, unit: UnitType, count: number) {
    if (editable.value) setCount(group, unit, count, session.value.savedUnits)
  }
  function load(fresh: boolean) {
    session.value = openSetup(auth.actor, fresh)
    original.value = JSON.stringify(draft.value)
    step.value = 1
    failure.value = ''
    published.value = false
  }
  function guard() {
    return (
      !busy.value &&
      (!dirty.value || window.confirm('تغییرات پروژه ذخیره نشده است. از تغییرات صرف‌نظر می‌کنید؟'))
    )
  }
  function mode(fresh: boolean) {
    if (fresh !== create.value && guard()) load(fresh)
  }
  function beforeUnload(event: BeforeUnloadEvent) {
    if (dirty.value) {
      event.preventDefault()
      event.returnValue = true
    }
  }
  onBeforeRouteLeave(guard)
  onMounted(() => {
    project.guardSwitch(() => {
      if (!guard()) return false
      // Changing role also navigates away. Confirm this discard just once.
      original.value = JSON.stringify(draft.value)
      return true
    })
    window.addEventListener('beforeunload', beforeUnload)
  })
  onUnmounted(() => {
    project.guardSwitch()
    window.removeEventListener('beforeunload', beforeUnload)
  })
  watch(
    () => project.active?.id,
    () => {
      if (auth.can('projects.read') && !busy.value && project.active?.id !== draft.value.id) load(false)
    },
  )
  watch(dirty, (value) => {
    if (value) published.value = false
  })
  function go(next: number) {
    failure.value = ''
    if (next > step.value && editable.value) {
      try {
        validateIdentity(draft.value)
        if (next > 2) {
          validateBoq(draft.value, wbs.value)
          syncCrews(draft.value, wbs.value)
        }
        if (next > 3) validateExecution(draft.value)
      } catch (error) {
        failure.value = projectError(error)
        return
      }
    }
    step.value = next
    window.scrollTo({ top: 0 })
  }
  async function publish() {
    if (!editable.value || !preview.value.plan) return
    failure.value = ''
    try {
      const id = await mutateAsync()
      project.selected = id
      load(false)
      step.value = 4
      published.value = true
      ui.notify('پروژه و زمان‌بندی با موفقیت ثبت شد.')
    } catch (error) {
      failure.value = projectError(error)
    }
  }
  return {
    auth,
    draft,
    wbs,
    step,
    failure,
    create,
    editable,
    dirty,
    summary,
    preview,
    published,
    busy,
    mode,
    go,
    publish,
    changeCount,
  }
}
export type Wizard = ReturnType<typeof useProjectWizard>
