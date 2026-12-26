import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { setCount, validateExecution, validateIdentity } from '../engines/projectWizard'
import type { FloorGroup, Project, UnitType } from '../types/project'
import { assertProtectedMatrix, retainOverrides, withMatrix } from '../engines/boqExpansion'
import { syncCrews, unitCounts, validateBoq } from '../engines/boq'
import { openSetup } from '../services/adapters'
import { useProject } from '../stores/project'
import { useAuth } from '../stores/auth'
import { useUi } from '../stores/ui'
import { projectError, useProjectSchedule } from './useProjectSchedule'

export function useProjectWizard() {
  const auth = useAuth(),
    project = useProject(),
    ui = useUi()
  type Setup = Awaited<ReturnType<typeof openSetup>>
  const session = ref<Setup>()
  const loading = ref(false)
  const ready = computed(() => !!session.value && !loading.value)
  let request = 0
  const draft = computed(() => session.value!.draft)
  const wbs = computed(() => session.value!.context.wbs)
  const create = computed(() => session.value!.create)
  const step = ref(1),
    failure = ref(''),
    published = ref(false)
  const version = computed(() => session.value!.version)
  const downloaded = ref('')
  const matrixStamp = computed(() => {
    const { selectionHash, matrixRevision } = withMatrix(draft.value)
    return matrixRevision + '-' + selectionHash
  })
  const staleTemplate = computed(() => !!downloaded.value && downloaded.value !== matrixStamp.value)
  function checkMatrix(next: Project) {
    assertProtectedMatrix(next, session.value!.context)
  }
  function applyMatrix(next: Project, confirmation?: string) {
    if (!editable.value) return false
    failure.value = ''
    try {
      checkMatrix(next)
      if (confirmation && !window.confirm(confirmation)) return false
      Object.assign(draft.value, next, { boqOverrides: retainOverrides(next) })
      return true
    } catch (error) {
      failure.value = projectError(error)
      return false
    }
  }
  const original = ref('')
  const dirty = computed(() => ready.value && original.value !== JSON.stringify(draft.value))
  const { preview, busy: saving, mutateAsync } = useProjectSchedule(computed(() => session.value!))
  const busy = computed(() => saving.value || loading.value)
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
    if (editable.value) setCount(group, unit, count, session.value!.savedUnits)
  }
  async function load(fresh: boolean) {
    const current = ++request
    loading.value = true
    failure.value = ''
    try {
      const next = await openSetup(auth.actor, fresh)
      if (request !== current) return false
      if (next.draft.id !== session.value?.draft.id) downloaded.value = ''
      session.value = next
      original.value = JSON.stringify(next.draft)
      step.value = 1
      published.value = false
      return true
    } catch (error) {
      if (request === current) {
        session.value = undefined
        failure.value = projectError(error)
      }
      return false
    } finally {
      if (request === current) loading.value = false
    }
  }
  void load(false)
  function guard() {
    return (
      !saving.value &&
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
  onBeforeRouteLeave(() => !auth.authenticated || guard())
  onMounted(() => {
    project.guardSwitch(() => {
      if (!guard()) return false
      // Changing role also navigates away. Confirm this discard just once.
      if (ready.value) original.value = JSON.stringify(draft.value)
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
      if (auth.can('projects.read') && !saving.value && project.active?.id !== session.value?.draft.id)
        void load(false)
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
        checkMatrix(draft.value)
        if (step.value === 1) draft.value.boqOverrides = retainOverrides(draft.value)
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
      if (!(await load(false))) return
      step.value = 4
      published.value = true
      ui.notify('پروژه و زمان‌بندی با موفقیت ثبت شد.')
    } catch (error) {
      failure.value = projectError(error)
    }
  }
  return {
    auth,
    ready,
    retry: () => load(false),
    checkMatrix,
    applyMatrix,
    version,
    matrixStamp,
    downloaded,
    staleTemplate,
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
