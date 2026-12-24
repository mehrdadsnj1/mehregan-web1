const path = (process.env.VITE_BASE_PATH || '/').replace(/^\/+|\/+$/g, '')
export const base = path ? `/${path}/` : '/'
