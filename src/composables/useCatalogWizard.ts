import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { toJalaali } from 'jalaali-js'
import { anchor } from '../engines/projectWizard'
import { placeActivities, validateDraft } from '../engines/catalogWizard'
import {
  buildingSummary,
  ensureBuildingScaffold,
  reconcileLocations,
  syncFloorGroups,
  syncSpecialties,
} from '../engines/catalogLbs'
import type { CatalogBoqPreview, CatalogPreview, CatalogRelease, CatalogWorkspace } from '../types/catalog'
import { catalog } from '../services/adapters'
import { ApiError } from '../services/apiClient'
import { useAuth } from '../stores/auth'
import { useProject } from '../stores/project'
import { useUi } from '../stores/ui'
import { uuid } from '../utils/crypto'
import { fa } from '../utils/persian'
import { projectError } from './useProjectSchedule'

export function useCatalogWizard(projectId: string, initialStep: number, created: (id: string) => void) {
  const auth = useAuth(),
    project = useProject(),
    ui = useUi(),
    router = useRouter()
  const step = ref(initialStep),
    busy = ref(false),
    ready = ref(false),
    failure = ref(''),
    stale = ref(false)
  const editable = computed(() => auth.can(projectId ? 'projects.update' : 'projects.create'))
  const workspace = ref<CatalogWorkspace>()
  const preview = ref<CatalogPreview>()
  const releases = ref<CatalogRelease[]>([])
  const today = toJalaali(new Date())
  const identity = reactive({
    name: '',
    code: '',
    startDate: fa([today.jy, today.jm, today.jd].join('/')),
    location: '',
    description: '',
    catalogReleaseVersion: '',
  })
  const original = ref('')
  const snapshot = () => JSON.stringify([identity, workspace.value])
  const dirty = computed(() => ready.value && original.value !== snapshot())
  const summary = computed(() =>
    workspace.value ? buildingSummary(workspace.value) : { floors: 0, units: 0, common: 0, activities: 0 },
  )

  function guard() {
    return (
      !busy.value &&
      (!dirty.value || window.confirm('تغییرات پروژه ذخیره نشده است. از تغییرات صرف‌نظر می‌کنید؟'))
    )
  }
  function beforeUnload(event: BeforeUnloadEvent) {
    if (dirty.value) {
      event.preventDefault()
      event.returnValue = true
    }
  }
  onBeforeRouteLeave(() => !auth.authenticated || guard())
  onMounted(() => {
    project.guardSwitch(guard)
    window.addEventListener('beforeunload', beforeUnload)
  })
  onUnmounted(() => {
    project.guardSwitch()
    window.removeEventListener('beforeunload', beforeUnload)
  })

  async function run(action: () => Promise<void>) {
    if (busy.value) return
    busy.value = true
    failure.value = ''
    try {
      await action()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'STALE_SETUP') stale.value = true
      failure.value = projectError(error)
    } finally {
      busy.value = false
    }
  }

  function load() {
    if (!guard()) return
    void run(async () => {
      ready.value = false
      if (projectId) {
        const d = await catalog.setup(projectId)
        const [year, month, day] = d.startDate.split('-').map(Number) as [number, number, number]
        const { jy, jm, jd } = toJalaali(year, month, day)
        Object.assign(identity, {
          name: d.name,
          code: d.code,
          startDate: fa([jy, jm, jd].join('/')),
          location: d.location ?? '',
          description: d.description ?? '',
          catalogReleaseVersion: d.catalogReleaseVersion,
        })
        ensureBuildingScaffold(d)
        syncSpecialties(d)
        workspace.value = d
      } else {
        releases.value = await catalog.releases()
        if (!releases.value.length) throw new Error('نسخه منتشرشده‌ای در بانک وجود ندارد.')
        const release = releases.value[0]!
        identity.catalogReleaseVersion = release.version
        const draft: CatalogWorkspace = {
          projectId: '',
          name: '',
          code: '',
          startDate: '',
          location: '',
          description: '',
          setupMode: 'catalog_v2',
          catalogReleaseVersion: release.version,
          release,
          setupRevision: 1,
          selectionHash: '',
          lbsLevels: [],
          selections: [],
          lbsNodes: [],
          lbsRelations: [],
          archetypes: [],
          boq: [],
          gates: [],
          execution: { crewContinuity: false, maxCrews: 6, floorGroups: [], specialties: [] },
        }
        ensureBuildingScaffold(draft)
        workspace.value = draft
      }
      original.value = snapshot()
      preview.value = undefined
      step.value = initialStep
      stale.value = false
      ready.value = true
    })
  }
  load()

  // Keep the original key on retry after a lost response, change it when the command changes.
  let previous = '',
    key = ''
  function requestKey(command: string, input: unknown) {
    const next = JSON.stringify([command, input])
    if (previous !== next) {
      previous = next
      key = uuid()
    }
    return key
  }

  async function create() {
    const name = identity.name.trim(),
      code = identity.code.trim()
    if (!name || !code) throw new Error('نام و کد پروژه را وارد کنید.')
    const d = workspace.value!
    reconcileLocations(d)
    syncFloorGroups(d)
    validateDraft(d, false)
    const input = {
      name,
      code,
      startDate: anchor(identity.startDate.trim()).iso,
      ...(identity.location.trim() && { location: identity.location.trim() }),
      ...(identity.description.trim() && { description: identity.description.trim() }),
      catalogReleaseVersion: identity.catalogReleaseVersion,
    }
    const result = await catalog.create(auth.actor, input, requestKey('create', input))
    // Persist the Step 1 floors, unit types, spaces and advanced LBS immediately.
    const layoutPayload = {
      selections: d.selections,
      lbsNodes: d.lbsNodes,
      lbsRelations: d.lbsRelations,
      archetypes: d.archetypes,
      boq: d.boq,
      execution: d.execution,
    }
    await catalog.save(result.id, result.setupRevision, layoutPayload, requestKey('create-layout', [result.id, layoutPayload]))
    original.value = snapshot()
    created(result.id)
  }

  async function save(force = false) {
    const d = workspace.value!
    if (!projectId || !editable.value || (!force && !dirty.value)) return
    reconcileLocations(d)
    syncFloorGroups(d)
    validateDraft(d, false)
    const saved = await catalog.save(projectId, d.setupRevision, d, requestKey('save', d))
    syncFloorGroups(saved)
    syncSpecialties(saved)
    workspace.value = saved
    original.value = snapshot()
    preview.value = undefined
  }

  function checkRevision(result: CatalogPreview | CatalogBoqPreview) {
    const d = workspace.value!
    if (result.setupRevision !== d.setupRevision || result.selectionHash !== d.selectionHash)
      throw new ApiError(409, {
        code: 'STALE_SETUP',
        message: 'پیش‌نویس پروژه تغییر کرده است. آخرین نسخه را بارگیری کنید.',
      })
  }

  function go(next: number) {
    if (next === step.value) return
    void run(async () => {
      if (!projectId) {
        if (editable.value && next === 2) await create()
        else throw new Error('ابتدا پروژه را از مرحله مشخصات و طبقات ایجاد کنید.')
        return
      }
      const d = workspace.value!
      if (next > 2 && !d.selections.length && editable.value)
        throw new Error('حداقل یک فعالیت از بانک انتخاب کنید.')
      if (next === 3 && editable.value) placeActivities(d)
      if (next === 4 && editable.value) {
        syncFloorGroups(d)
        syncSpecialties(d)
      }
      if (next === 5) validateDraft(d, true)
      await save()
      if (next === 5) {
        const result = await catalog.preview(projectId)
        checkRevision(result)
        preview.value = result
      }
      step.value = next
      window.scrollTo({ top: 0 })
    })
  }

  async function publish() {
    if (!editable.value || !preview.value || dirty.value || busy.value || stale.value) return
    let success = false
    await run(async () => {
      const revision = preview.value!.setupRevision
      await catalog.publish(projectId, revision, requestKey('publish', revision))
      success = true
    })
    if (success) {
      ui.notify('زمان‌بندی پروژه منتشر شد.')
      await router.push({ name: 'gantt' })
    }
  }

  return {
    auth,
    project,
    step,
    busy,
    ready,
    failure,
    stale,
    editable,
    dirty,
    workspace,
    preview,
    releases,
    identity,
    summary,
    load,
    go,
    save,
    run,
    checkRevision,
    publish,
  }
}
export type CatalogWizard = ReturnType<typeof useCatalogWizard>
