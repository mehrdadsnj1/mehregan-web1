import { applyBoqChanges } from '../../../engines/boq'
import type { Actor } from '../../../types/rbac'
import type { Project } from '../../../types/project'
import type { InventoryItem } from '../../../types/warehouse'
import type { MasterWbsItem, WbsLibrary } from '../../../types/wbs'
import { parseBoq as readBoq } from '../../boqExcel'
import { validateBoqPreview } from '../../projects'
import { parseWbs } from '../../wbsExcel'
import { previewWbsImport, importWbs } from '../../wbs'
import type { WbsPreview } from '../contract'

export { login, logout, changePassword, requestPasswordReset } from '../../auth'
export {
  createUser,
  resetUserPassword,
  setUserActive,
  saveRole,
  createRole,
  deleteRole,
  updateAssignments,
  setModuleEnabled,
} from '../../access'
export { updateProfile, updatePresence, updatePreferences, listSessions } from '../../profile'
export { createSnapshot, listSnapshots, exportSnapshot, importSnapshot, restoreSnapshot } from '../../backup'
export { saveWbsItem, deleteWbsItem } from '../../wbs'
export { exportWbs } from '../../wbsExcel'
export { exportBoq } from '../../boqExcel'
export { openSetup, publishProject, deleteProject } from '../../projects'
export {
  openGantt,
  saveGantt,
  publishSchedule,
  previewOptimization,
  operationalSchedule,
} from '../../schedule'
export {
  checkConsumption,
  reviewVariance,
  checkIn,
  checkOut,
  receivePurchase,
  openWarehouse,
  resourceReminders,
} from '../../warehouse'
export { createPurchase, openProcurement, referPurchase, saveOrder } from '../../procurement'
export { openDailyReports, submitReport, saveDraft } from '../../dailyReports'
export { openApprovals, reviewReport, resolveVariance } from '../../approvals'
export { openStatements, recordAsBuilt, upsertStatementDeduction, finalizeStatements } from '../../statements'
export { exportStatementsExcel } from '../../statementExcel'
export { openDashboard } from '../../dashboard'

// Match the API dry run, including changes made while the workbook was being read.
export async function parseBoq(
  data: ArrayBuffer,
  project: Project,
  wbs: MasterWbsItem[],
  actor: Actor,
  version: string,
) {
  validateBoqPreview(actor, project, version)
  const changes = await readBoq(data, project, wbs)
  const updated = applyBoqChanges(project, changes.map(({ label: _label, ...line }) => line))
  validateBoqPreview(actor, updated, version)
  return changes
}

export async function previewWbsFile(
  actor: Actor,
  data: ArrayBuffer,
  items: InventoryItem[],
  expected: WbsLibrary,
): Promise<WbsPreview> {
  const library = await parseWbs(data, items)
  const changes = previewWbsImport(actor, library)
  return { library, changes, version: JSON.stringify(expected) }
}

export function commitWbsFile(actor: Actor, preview: WbsPreview) {
  return importWbs(actor, preview.library, JSON.parse(preview.version))
}
