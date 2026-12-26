import { validUploadUrl } from './mediaUrl'
import { uuid } from '../utils/crypto'
import { routes } from './adapters/api/routes'
import { apiClient } from './apiClient'
import { isApi } from './config'

export type ImageKind = 'avatarUrl' | 'signatureUrl'

type MediaKind = ImageKind | 'sitePhoto'
const maxDataUrlLength = 135000

async function uploadImage(blob: Blob, kind: MediaKind) {
  const form = new FormData()
  form.append('file', blob, 'image.' + blob.type.slice(6))
  form.append('kind', kind)
  const result = await apiClient.upload<{ url: string }>(routes.uploadMedia[1], form, {
    idempotencyKey: uuid(),
  })
  if (validUploadUrl(result?.url)) return result.url
  throw new Error('نشانی تصویر دریافتی معتبر نیست.')
}

async function encode(canvas: HTMLCanvasElement, quality: number) {
  if (!isApi) {
    const url = canvas.toDataURL('image/webp', quality)
    if (/^data:image\/(webp|png);base64,/.test(url) && url.length <= maxDataUrlLength) return url
    return
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', quality))
  if (!blob?.size || !['image/webp', 'image/png'].includes(blob.type)) return
  const encodedLength = 4 * Math.ceil(blob.size / 3) + ('data:' + blob.type + ';base64,').length
  if (encodedLength <= maxDataUrlLength) return blob
}

async function decode(file: File) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file)
  const src = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = reject
      image.src = src
    })
    return image
  } finally {
    URL.revokeObjectURL(src)
  }
}

export async function compress(file: File, kind: MediaKind) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error('یک تصویر PNG، JPEG یا WebP تا ۱۰ مگابایت انتخاب کنید.')
  const image = await decode(file).catch(() => {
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
        const result = await encode(canvas, quality)
        if (result) return typeof result === 'string' ? result : uploadImage(result, kind)
      }
    }
    throw new Error('تصویر پس از فشرده‌سازی هنوز بزرگ است.')
  } finally {
    if ('close' in image) image.close()
  }
}
