import { ref, shallowRef } from 'vue'
import type { MasterWbs } from './useMasterWbs'
import type { WbsPreview } from '../services/adapters/contract'
import { exportWbs, previewWbsFile, commitWbsFile } from '../services/adapters'
import { downloadWorkbook } from '../utils/excel'

export function useWbsExcel({ library, auth, inventory, failure, persist }: MasterWbs) {
  const working = ref(false),
    error = ref('')
  const preview = shallowRef<WbsPreview>()
  async function run(action: () => Promise<void>) {
    error.value = ''
    working.value = true
    try {
      await action()
    } catch (e) {
      const text = (e as Error).message
      error.value = /[آ-ی]/.test(text) ? text : 'خواندن یا ساخت فایل اکسل انجام نشد.'
    } finally {
      working.value = false
    }
  }
  function download() {
    return run(async () => {
      if (!auth.can('wbs.read')) throw new Error('مجوز مشاهده ندارید.')
      downloadWorkbook(await exportWbs(library.value), 'Mehregan-WBS.xlsx')
    })
  }
  function choose(file?: File) {
    preview.value = undefined
    if (!file) return
    return run(async () => {
      if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024)
        throw new Error('فایل ‎.xlsx با حجم حداکثر ۵ مگابایت انتخاب کنید.')
      preview.value = await previewWbsFile(
        auth.actor,
        await file.arrayBuffer(),
        inventory.value,
        library.value,
      )
    })
  }
  async function apply() {
    if (!preview.value) return false
    const current = preview.value
    const ok = await persist(() => commitWbsFile(auth.actor, current), 'بانک ساختار شکست به‌روزرسانی شد.')
    error.value = failure.value
    return ok
  }
  return { working, error, preview, choose, download, apply }
}
