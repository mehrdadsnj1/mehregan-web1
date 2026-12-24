import { isApi } from './services/config'

export const demoSwitcherEnabled =
  !isApi && (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_SWITCHER === 'true')
