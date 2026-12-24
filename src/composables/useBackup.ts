import { computed, ref, shallowRef, watch } from 'vue'
import { useAuth } from '../stores/auth'
import { allSlices, type Slice, type Snapshot } from '../types/backup'
import {
  createSnapshot,
  listSnapshots,
  exportSnapshot,
  importSnapshot,
  restoreSnapshot,
} from '../services/adapters'
import { useAction } from './useAction'

export function useBackup() {
  const auth = useAuth()
  const { run, error, pending } = useAction()
  const history = shallowRef<Snapshot[]>([]),
    uploaded = shallowRef<Snapshot>()
  const mode = ref('backup'),
    source = ref(''),
    selected = ref<Slice[]>([...allSlices]),
    confirming = ref(false)
  const options = computed(() => [
    ...(uploaded.value ? [{ value: 'file', label: 'فایل بارگذاری‌شده' }] : []),
    ...history.value.map((s) => ({
      value: s.id,
      label:
        new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'medium' }).format(
          new Date(s.createdAt),
        ) +
        ' · ' +
        s.domains.length.toLocaleString('fa-IR') +
        ' بخش',
    })),
  ])
  const snapshot = computed(() =>
    source.value === 'file' ? uploaded.value : history.value.find((s) => s.id === source.value),
  )
  const available = computed(() => (mode.value === 'backup' ? allSlices : (snapshot.value?.domains ?? [])))
  watch([mode, snapshot], () => {
    selected.value = mode.value === 'backup' ? [...allSlices] : []
  })
  async function refresh() {
    history.value = await listSnapshots(auth.actor)
    source.value = history.value[0]?.id ?? ''
  }
  void run(refresh)
  function create() {
    return run(async () => {
      await createSnapshot(auth.actor, selected.value)
      await refresh()
    }, 'نسخه پشتیبان ذخیره شد.')
  }
  function download() {
    return run(async () => {
      const item = snapshot.value!
      const json = await exportSnapshot(auth.actor, item)
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'Mehregan-' + item.createdAt.slice(0, 10) + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })
  }
  function upload(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    return run(async () => {
      source.value = ''
      uploaded.value = undefined
      if (file.size > 5_000_000) throw new Error('حجم فایل بیش از حد مجاز است.')
      uploaded.value = await importSnapshot(auth.actor, await file.text())
      source.value = 'file'
      mode.value = 'restore'
    }, 'فایل بررسی شد. بخش‌های بازیابی را انتخاب کنید.')
  }
  function restore() {
    return run(async () => {
      await restoreSnapshot(auth.actor, snapshot.value!, selected.value)
      confirming.value = false
      selected.value = []
    }, 'بخش‌های انتخاب‌شده بازیابی شدند.')
  }
  return {
    mode,
    source,
    options,
    snapshot,
    selected,
    available,
    confirming,
    error,
    pending,
    create,
    download,
    upload,
    restore,
  }
}
