import { ref, shallowRef } from 'vue'
import { mergeBoq } from '../engines/boq'
import type { BoqChange } from '../services/boqExcel'
import { exportBoq, parseBoq } from '../services/adapters'
import { downloadWorkbook } from '../utils/excel'
import type { Wizard } from './useProjectWizard'

export function useBoqExcel({ draft, wbs, editable, auth }: Wizard) {
  const working = ref(false),
    error = ref(''),
    filename = ref(''),
    open = ref(false)
  const preview = shallowRef<BoqChange[]>([])
  let original = ''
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
    return run(async () =>
      downloadWorkbook(await exportBoq(draft.value, wbs.value, auth.actor), 'Mehregan-BOQ.xlsx'),
    )
  }
  function choose(file: File) {
    if (!editable.value) return
    open.value = true
    filename.value = file.name
    preview.value = []
    original = JSON.stringify(draft.value)
    return run(async () => {
      if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024)
        throw new Error('فایل ‎.xlsx با حجم حداکثر ۵ مگابایت انتخاب کنید.')
      preview.value = await parseBoq(await file.arrayBuffer(), draft.value, wbs.value, auth.actor)
    })
  }
  function apply() {
    if (!editable.value || !preview.value.length) return
    if (original !== JSON.stringify(draft.value)) {
      error.value = 'پیش‌نویس تغییر کرده است. فایل را دوباره بررسی کنید.'
      return
    }
    draft.value.boq = mergeBoq(
      draft.value.boq,
      preview.value.map(({ label, ...line }) => line),
    )
    open.value = false
  }
  return { working, error, filename, open, preview, download, choose, apply }
}
