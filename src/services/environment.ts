type Environment = {
  VITE_DATA_SOURCE?: string
  VITE_API_BASE_URL?: string
  VITE_WS_URL?: string
}

export function parseConfig(env: Environment) {
  const dataSource = env.VITE_DATA_SOURCE || 'mock'
  if (dataSource !== 'mock' && dataSource !== 'api')
    throw new Error('VITE_DATA_SOURCE باید mock یا api باشد.')
  const apiBaseUrl = env.VITE_API_BASE_URL?.trim() ?? ''
  const wsUrl = env.VITE_WS_URL?.trim() ?? ''
  if (dataSource === 'api') {
    if (!apiBaseUrl) throw new Error('در حالت api مقدار VITE_API_BASE_URL الزامی است.')
    if (!validUrl(apiBaseUrl, /^https?:\/\//i, true)) throw new Error('نشانی VITE_API_BASE_URL معتبر نیست.')
    if (wsUrl && !validUrl(wsUrl, /^wss?:\/\//i)) throw new Error('نشانی VITE_WS_URL معتبر نیست.')
  }
  return { dataSource, apiBaseUrl: apiBaseUrl.replace(/\/+$/, ''), wsUrl }
}

function validUrl(value: string, protocol: RegExp, relative = false) {
  if (/[\\?#\s]/.test(value)) return false
  if (relative && /^\/(?!\/)/.test(value)) return true
  if (!protocol.test(value)) return false
  try {
    const url = new URL(value)
    return Boolean(url.hostname && !url.username && !url.password)
  } catch {
    return false
  }
}
