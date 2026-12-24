import { parseConfig } from './environment'
export { parseConfig }

export const isApi = import.meta.env.VITE_DATA_SOURCE === 'api'
export const { apiBaseUrl, wsUrl } = parseConfig({
  VITE_DATA_SOURCE: import.meta.env.VITE_DATA_SOURCE,
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_WS_URL: import.meta.env.VITE_WS_URL,
})
