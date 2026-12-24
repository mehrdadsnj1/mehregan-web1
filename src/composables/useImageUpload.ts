import { compress, type ImageKind } from '../services/media'
import { useAction } from './useAction'

export { compress, type ImageKind }

export function useImageUpload(save: (key: ImageKind, value: string) => Promise<void>) {
  const { run, pending } = useAction()
  function upload(event: Event, key: ImageKind) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file) return run(async () => save(key, await compress(file, key)), 'تصویر ذخیره شد.')
  }
  function remove(key: ImageKind) {
    return run(() => save(key, ''), 'تصویر حذف شد.')
  }
  return { upload, remove, processing: pending }
}
