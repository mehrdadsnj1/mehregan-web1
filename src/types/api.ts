export interface ApiErrorEnvelope {
  code: string
  message: string
  fieldErrors?: Record<string, string | string[]>
  details?: unknown
}

export interface ApiRequestOptions {
  auth?: boolean
  signal?: AbortSignal
  timeoutMs?: number
  headers?: HeadersInit
  idempotencyKey?: string
  revision?: number | string
  responseType?: 'json' | 'blob'
}

export interface AccessTokenResponse {
  accessToken: string
}
