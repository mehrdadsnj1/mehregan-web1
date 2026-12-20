import { useAction } from './useAction'
export type ImageKind = 'avatarUrl' | 'signatureUrl'

export async function compress(file: File, kind: ImageKind | 'sitePhoto') {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error('یک تصویر PNG، JPEG یا WebP تا ۱۰ مگابایت انتخاب کنید.')
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('خواندن تصویر ممکن نیست.')
  })
  try {
    const canvas = document.createElement('canvas')
    const [maxWidth, maxHeight] = kind === 'sitePhoto' ? [960, 960] : [kind === 'avatarUrl' ? 256 : 400, 256]
    const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height)
    for (const factor of kind === 'sitePhoto' ? [1, 0.75, 0.5] : [1]) {
      canvas.width = Math.max(1, Math.round(image.width * scale * factor))
      canvas.height = Math.max(1, Math.round(image.height * scale * factor))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('پردازش تصویر ممکن نیست.')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.86, 0.7, 0.5]) {
        const url = canvas.toDataURL('image/webp', quality)
        if (/^data:image\/(webp|png);base64,/.test(url) && url.length <= 135000) return url
      }
    }
    throw new Error('تصویر پس از فشرده‌سازی هنوز بزرگ است.')
  } finally {
    image.close()
  }
}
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
