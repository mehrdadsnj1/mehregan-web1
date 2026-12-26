export async function copyText(text: string): Promise<boolean> {
  try {
    if (globalThis.isSecureContext && typeof globalThis.navigator?.clipboard?.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Permission denied. Try the user-initiated DOM copy below.
  }
  if (typeof document === 'undefined') return false
  const active = document.activeElement as HTMLElement | null
  let field: HTMLTextAreaElement | undefined
  try {
    field = document.createElement('textarea')
    field.value = text
    field.readOnly = true
    field.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'
    // The rest of the page is inert while a modal dialog is open.
    const host = active?.closest('dialog[open]') ?? document.querySelector('dialog[open]') ?? document.body
    host.appendChild(field)
    field.focus()
    field.select()
    field.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field?.remove()
    active?.focus?.()
  }
}
