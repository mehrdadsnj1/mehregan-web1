import type { Actor } from '../../../types/rbac'
import type { InventoryItem } from '../../../types/warehouse'
import type { WbsLibrary } from '../../../types/wbs'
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
export { parseBoq, exportBoq } from '../../boqExcel'
export { openSetup, publishProject } from '../../projects'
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
