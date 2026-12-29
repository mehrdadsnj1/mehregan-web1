import { syncCrews } from '../../../engines/boq'
import { normalizeMatrix, withMatrix } from '../../../engines/boqExpansion'
import { prepareLayout } from '../../../engines/projectWizard'
import type { Project } from '../../../types/project'
import { downloadWorkbook } from '../../../utils/excel'
import { apiClient } from '../../apiClient'
import type { ApiAdapter } from '../contract'
import { get, pathFor, send } from './transport'
import { fromWire, toWire } from './wire'

type Result<K extends keyof ApiAdapter> = Awaited<ReturnType<ApiAdapter[K]>>
type SetupWorkspace = Pick<Result<'openSetup'>, 'draft' | 'context' | 'version'>

function workbook(data: ArrayBuffer) {
  if (data.byteLength > 5 * 1024 * 1024) throw new Error('حجم فایل اکسل نباید بیش از ۵ مگابایت باشد.')
  const form = new FormData()
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  form.append('file', new Blob([data], { type }), 'workbook.xlsx')
  return form
}

// Issued schedules belong to the baseline endpoint. The server derives the ISO anchor from startDate.
function projectInput({
  baseline: _baseline,
  scheduleRevision: _revision,
  startISO: _iso,
  ...draft
}: Project) {
  return withMatrix(draft)
}

export const planning = {
  saveWbsItem({ projectId }, item, relations) {
    return send<string>('saveWbsItem', { projectId, itemId: item.id }, { item, relations })
  },
  deleteWbsItem({ projectId }, itemId) {
    return send<void>('deleteWbsItem', { projectId, itemId })
  },
  async exportWbs(_library) {
    const blob = await apiClient.download(pathFor('exportWbs'))
    return blob.arrayBuffer()
  },
  async previewWbsFile({ projectId }, data, _items, _expected) {
    const preview = await apiClient.upload<unknown>(pathFor('parseWbs', { projectId }), workbook(data))
    return fromWire<Result<'previewWbsFile'>>(preview)
  },
  commitWbsFile({ projectId }, preview) {
    return send<Result<'commitWbsFile'>>('importWbs', { projectId }, preview.library, preview.version)
  },
  async openSetup({ projectId }, create = false) {
    const session = await get<SetupWorkspace>(create ? 'newSetup' : 'openSetup', { projectId })
    const { draft, context } = session
    normalizeMatrix(draft)
    if (create) delete draft.selectionHash
    prepareLayout(draft)
    const savedUnits = new Map(draft.floorGroups.flatMap((g) => g.floors).map((f) => [f.id, [...f.units]]))
    syncCrews(draft, context.wbs)
    return { ...session, create, savedUnits }
  },
  publishProject({ projectId }, input, create, version, idempotencyKey) {
    const operation = create ? 'createProject' : 'publishProject'
    return send<string>(operation, { projectId }, projectInput(input), version, idempotencyKey)
  },
  deleteProject(_actor, projectId) {
    return send<void>('deleteProject', { projectId })
  },
  async exportBoq(project, _wbs, { projectId }) {
    const path = pathFor('exportBoq', { projectId })
    const blob = await apiClient.post<Blob>(path, toWire(projectInput(project)), { responseType: 'blob' })
    return blob.arrayBuffer()
  },
  async parseBoq(data, project, _wbs, { projectId }, version) {
    if (!version) throw new Error('نسخه اطلاعات در دسترس نیست. صفحه را دوباره بارگیری کنید.')
    const form = workbook(data)
    form.append('project', JSON.stringify(toWire(projectInput(project))))
    const path = pathFor('parseBoq', { projectId }) + '?dryRun=true'
    const changes = await apiClient.upload<unknown>(path, form, { revision: version })
    return fromWire<Result<'parseBoq'>>(changes)
  },
  openGantt({ projectId }) {
    return get<Result<'openGantt'>>('openGantt', { projectId })
  },
  previewOptimization({ projectId }, version, target) {
    return send<Result<'previewOptimization'>>('previewOptimization', { projectId }, { target }, version)
  },
  saveGantt({ projectId }, version, change) {
    return send<Result<'saveGantt'>>('saveGantt', { projectId }, change, version)
  },
  publishSchedule({ projectId }, version) {
    return send<Result<'publishSchedule'>>('publishSchedule', { projectId }, undefined, version)
  },
  operationalSchedule() {
    return get<Result<'operationalSchedule'>>('operationalSchedule')
  },
  async exportStatementsExcel(workspace, rows, deductions, scopeLabel = 'همه پیمانکاران') {
    const path = pathFor('exportStatementsExcel', { projectId: workspace.projectId })
    const selection = {
      statementIds: rows.map((row) => row.statement.id),
      varianceDecisionIds: deductions.map((row) => row.varianceDecisionId),
      scopeLabel,
    }
    const blob = await apiClient.post<Blob>(path, selection, { responseType: 'blob' })
    const datePart = workspace.today.replace(/\//g, '-')
    downloadWorkbook(await blob.arrayBuffer(), `mehregan-statements-${datePart}.xlsx`)
  },
} satisfies Partial<ApiAdapter>
