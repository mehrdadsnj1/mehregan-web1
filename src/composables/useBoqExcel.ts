import { computed, ref, shallowRef } from 'vue'
import { applyBoqChanges, validateBoq } from '../engines/boq'
import type { Project } from '../types/project'
import type { BoqChange } from '../services/boqExcel'
import { exportBoq, parseBoq } from '../services/adapters'
import { downloadWorkbook } from '../utils/excel'
import type { Wizard } from './useProjectWizard'

export function useBoqExcel(wizard: Wizard) {
  const { draft, wbs, editable, auth, version, checkMatrix, downloaded, matrixStamp } = wizard
  const working = ref(false),
    error = ref(''),
    filename = ref(''),
    open = ref(false)
  const changes = shallowRef<BoqChange[]>([])
  const preview = ref<Project>()
  let original = ''

  const invalid = computed(() => {
    if (!preview.value) return ''
    try {
      checkMatrix(preview.value)
      validateBoq(preview.value, wbs.value, false)
      return ''
    } catch (e) {
      return (e as Error).message
    }
  })
  async function run(action: () => Promise<void>) {
    working.value = true
    error.value = ''
    try {
      await action()
    } catch (e) {
      const message = (e as Error).message
      error.value = /[آ-ی]/.test(message) ? message : 'پردازش اکسل انجام نشد.'
    } finally {
      working.value = false
    }
  }
  function download() {
    if (!auth.can('projects.read')) return
    const stamp = matrixStamp.value
    return run(async () => {
      downloadWorkbook(await exportBoq(draft.value, wbs.value, auth.actor), 'Mehregan-BOQ.xlsx')
      downloaded.value = stamp
    })
  }
  function start(name: string) {
    original = JSON.stringify(draft.value)
    open.value = true
    filename.value = name
    changes.value = []
    error.value = ''
    preview.value = undefined
  }
  function review() {
    start('')
    preview.value = { ...draft.value, boqOverrides: [...(draft.value.boqOverrides ?? [])] }
  }
  function choose(file: File) {
    if (!editable.value) return
    start(file.name)
    return run(async () => {
      if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024)
        throw new Error('فایل ‎.xlsx با حجم حداکثر ۵ مگابایت انتخاب کنید.')
      const project = draft.value
      const result = await parseBoq(await file.arrayBuffer(), project, wbs.value, auth.actor, version.value)
      changes.value = result
      preview.value = applyBoqChanges(
        project,
        result.map(({ label, ...line }) => line),
      )
    })
  }
  function apply() {
    if (!editable.value || !preview.value || invalid.value || error.value) return
    if (original !== JSON.stringify(draft.value)) {
      error.value = 'پیش‌نویس تغییر کرده است. فایل را دوباره بررسی کنید.'
      return
    }
    const { boq, boqOverrides } = preview.value
    Object.assign(draft.value, { boq, boqOverrides })
    open.value = false
  }
  return { working, error, invalid, changes, preview, filename, open, choose, apply, download, review }
}
