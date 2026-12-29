import { ref, watch } from 'vue'
import { apiClient } from '../services/apiClient'
import { apiBaseUrl, isApi } from '../services/config'
import { mediaSrc } from '../services/mediaUrl'

// Never use a stored absolute URL as the destination of an authenticated request.
function privatePath(src: string) {
  const base = new URL(apiBaseUrl, window.location.origin)
  const url = new URL(src, base)
  if (url.origin !== base.origin || url.search || url.hash) return
  const prefix = base.pathname.replace(/\/$/, '')
  if (!url.pathname.startsWith(prefix + '/')) return
  const path = url.pathname.slice(prefix.length)
  if (/^\/media\/[\w-]+$/.test(path)) return path
}

export function useMediaSrc(source: () => string) {
  const src = ref<string>()
  watch(
    source,
    async (value, _, onCleanup) => {
      src.value = undefined
      if (!value) return
      const controller = new AbortController()
      let objectUrl: string | undefined
      onCleanup(() => {
        controller.abort()
        if (objectUrl) URL.revokeObjectURL(objectUrl)
      })
      try {
        const resolved = mediaSrc(value)
        const path = isApi && privatePath(resolved)
        if (!path) {
          src.value = resolved
          return
        }
        const blob = await apiClient.download(path, { signal: controller.signal })
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        src.value = objectUrl
      } catch {
        // Never retry a failed private request via an unauthenticated <img>.
        if (!controller.signal.aborted) src.value = undefined
      }
    },
    { immediate: true },
  )
  return src
}
