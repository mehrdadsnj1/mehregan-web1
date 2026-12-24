import type { Actor } from '../../types/rbac'
import type { WbsLibrary } from '../../types/wbs'
import type { previewWbsImport } from '../wbs'

export interface WbsPreview {
  library: WbsLibrary
  changes: ReturnType<typeof previewWbsImport>
  version: string
}

type Local = typeof import('./mock')
type Result<K extends keyof Local> = Awaited<ReturnType<Local[K]>>
type Args<K extends keyof Local> = K extends 'exportBoq' | 'parseBoq'
  ? [...Parameters<Local[K]>, actor: Actor]
  : K extends 'operationalSchedule'
    ? []
    : K extends
          | 'receivePurchase'
          | 'referPurchase'
          | 'saveOrder'
          | 'upsertStatementDeduction'
          | 'finalizeStatements'
      ? [...Parameters<Local[K]>, revision?: number]
      : Parameters<Local[K]>

export type ApiAdapter = {
  [K in keyof Local]: (...args: Args<K>) => Promise<Result<K>>
}

export type ServiceAdapter = {
  [K in keyof Local]: (...args: Args<K>) => Promise<Result<K>> | ReturnType<Local[K]>
}
