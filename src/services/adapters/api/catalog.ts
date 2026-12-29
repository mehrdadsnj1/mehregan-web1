import type {
  CatalogBoqPreview, CatalogDetail, CatalogDraft, CatalogGate, CatalogPreview, CatalogProject,
  CatalogRelease, CatalogTreeNode, CatalogWorkspace, CreateCatalogProject, GateCheck, LbsLevel,
} from '../../../types/catalog'
import type { Actor } from '../../../types/rbac'
import { uuid } from '../../../utils/crypto'
import { apiClient } from '../../apiClient'
import { invalidateApi, pathFor } from './transport'
import { routes } from './routes'

type Mutation = 'createCatalogProject' | 'saveCatalogSetup' | 'publishCatalogSetup' | 'updateCatalogGate'

// Keep the catalog's decimal strings exact. The legacy wire codec converts quantities to numbers.
async function mutate<T>(operation: Mutation, params: Record<string, string>, body: unknown,
  revision?: number, idempotencyKey = uuid()): Promise<T> {
  if (operation !== 'createCatalogProject' && !Number.isSafeInteger(revision))
    throw new Error('نسخه تنظیمات پروژه در دسترس نیست.')
  const result = await apiClient[routes[operation][0]]<T>(pathFor(operation, params), body, {
    ...(revision !== undefined && { revision }), idempotencyKey,
  })
  await invalidateApi()
  return result
}

export const apiCatalog = {
  releases: () => apiClient.get<CatalogRelease[]>(pathFor('catalogReleases')),
  tree(version: string, filters: { q?: string; branch?: string; schedulableOnly?: boolean } = {}) {
    const query = new URLSearchParams()
    for (const [k,v] of Object.entries(filters)) if (v !== undefined) query.set(k, String(v))
    return apiClient.get<CatalogTreeNode[]>(pathFor('catalogTree', { version }) + (query.size ? '?' + query : ''))
  },
  node: (version: string, code: string) => apiClient.get<CatalogDetail>(pathFor('catalogNode', { version, code })),
  gates: (version: string) => apiClient.get<CatalogGate[]>(pathFor('catalogGates', { version })),
  levels: (version: string) => apiClient.get<LbsLevel[]>(pathFor('catalogLevels', { version })),
  create: (_actor: Actor, input: CreateCatalogProject, key?: string) =>
    mutate<CatalogProject & { id: string }>('createCatalogProject', {}, input, undefined, key),
  setup: (projectId: string) => apiClient.get<CatalogWorkspace>(pathFor('catalogSetup', { projectId })),
  save(projectId: string, revision: number, draft: CatalogDraft, key?: string) {
    const { selections, lbsNodes, lbsRelations, archetypes, boq, execution } = draft
    return mutate<CatalogWorkspace>('saveCatalogSetup', { projectId }, {
      selections: selections.map(({ wbsCode, specialty, titleOverride, rateSource, dailyRate,
        selectedEvidenceCode, crewSize, defaultManualDays }) => ({
        wbsCode, specialty, titleOverride, rateSource, dailyRate, selectedEvidenceCode, crewSize, defaultManualDays,
      })),
      lbsNodes, lbsRelations, archetypes, boq, execution,
    }, revision, key)
  },
  preview: (projectId: string) =>
    apiClient.post<CatalogPreview>(pathFor('previewCatalogSetup', { projectId }) + '?dryRun=true'),
  publish: (projectId: string, revision: number, key?: string) =>
    mutate<CatalogPreview>('publishCatalogSetup', { projectId }, undefined, revision, key),
  download: (projectId: string) =>
    apiClient.post<Blob>(pathFor('exportCatalogBoq', { projectId }), undefined, { responseType: 'blob' }),
  upload(projectId: string, file: Blob) {
    if (file.size > 5 * 1024 * 1024) throw new Error('حجم فایل اکسل نباید بیش از ۵ مگابایت باشد.')
    const form = new FormData()
    form.append('file', file, 'boq.xlsx')
    return apiClient.upload<CatalogBoqPreview>(pathFor('previewCatalogBoq', { projectId }) + '?dryRun=true', form)
  },
  updateGate: (actor: Actor, taskId: string, gateCode: string, revision: number,
    input: Pick<GateCheck, 'status' | 'note'>, key?: string) =>
    mutate<GateCheck & { setupRevision: number }>('updateCatalogGate',
      { projectId: actor.projectId, taskId, gateCode }, { status: input.status, note: input.note }, revision, key),
}
