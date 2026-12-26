import { uuid } from '../utils/crypto'
import { cloneData, hasOwn } from '../utils/browser'
import { migrateReportLinks } from './reportMigration'
import { migrateWarehouse } from '../engines/procurementRules'
import { migrateWbs } from '../engines/wbsRules'
import { migrateProjects } from '../engines/projectWizard'
import { slices, type Slice, type Snapshot } from '../types/backup'
import type { Actor } from '../types/rbac'
import type { DemoData } from './seedData'
import { inspect, transaction } from './mockDb'
import { checkAccess, requireAdmin } from './access'
import { normalizeRole, permissionCatalog } from './permissions'
import { validateSnapshot } from './backupSchema'
import { migrateReviewGrants, migrateStatementGrants, migrateUsers } from './seedAccess'

function pick(source: Partial<DemoData>, domains: Slice[]) {
  if (!domains.length || domains.some((id) => !hasOwn(slices, id)))
    throw new Error('حداقل یک بخش معتبر انتخاب کنید.')
  const data: Partial<DemoData> = {}
  for (const id of new Set(domains))
    for (const key of slices[id].keys) {
      if (!hasOwn(source, key)) throw new Error('بخش انتخابی در این نسخه موجود نیست.')
      Object.assign(data, { [key]: source[key] })
    }
  return data
}
export async function createSnapshot(actor: Actor, domains: Slice[]) {
  return transaction((db) => {
    requireAdmin(db, actor)
    const snapshot: Snapshot = {
      version: 1,
      setupVersion: db.setupVersion,
      id: uuid(),
      createdAt: new Date().toISOString(),
      createdBy: actor.userId,
      domains: [...new Set(domains)],
      data: cloneData(pick(db, domains)),
    }
    validateSnapshot(snapshot)
    db.snapshots.unshift(snapshot)
    return snapshot
  })
}
export async function listSnapshots(actor: Actor) {
  const db = inspect()
  requireAdmin(db, actor)
  return db.snapshots
}
export async function exportSnapshot(actor: Actor, snapshot: Snapshot) {
  requireAdmin(inspect(), actor)
  validateSnapshot(snapshot)
  return JSON.stringify(snapshot)
}
export async function importSnapshot(actor: Actor, json: string) {
  requireAdmin(inspect(), actor)
  let input: unknown
  try {
    input = JSON.parse(json)
  } catch {
    throw new Error('فایل JSON خوانده نشد.')
  }
  validateSnapshot(input)
  return input
}
export async function restoreSnapshot(actor: Actor, snapshot: Snapshot, domains: Slice[]) {
  transaction((db) => {
    requireAdmin(db, actor)
    validateSnapshot(snapshot)
    // Rebuild solely from the allowlist. Never merge an uploaded object into the database.
    const legacy = (snapshot.setupVersion ?? 0) < 5
    const legacyStatements = (snapshot.setupVersion ?? 0) < 7
    const source: Partial<DemoData> = {
      ...(legacy && snapshot.domains.includes('warehouse') ? { varianceDecisions: [] } : {}),
      ...(legacyStatements && snapshot.domains.includes('statements') ? { statementDeductions: [] } : {}),
      ...snapshot.data,
    }
    const selected = pick(source, domains)
    Object.assign(db, JSON.parse(JSON.stringify(selected)))
    if (domains.includes('warehouse')) migrateWarehouse(db)
    if (domains.includes('warehouse') || domains.includes('reports')) {
      // Only migrate the selected slices, preserving unrelated live records.
      migrateReportLinks({
        ...db,
        reports: domains.includes('reports') ? db.reports : [],
        transactions: domains.includes('warehouse') ? db.transactions : [],
      })
    }
    if (domains.includes('wbs')) migrateWbs(db.wbs)
    if (domains.includes('projects')) {
      migrateProjects(db)
      delete db.setupReplays
    }
    if (domains.includes('users')) {
      if (legacy) migrateReviewGrants(db.roles)
      if (legacyStatements) migrateStatementGrants(db.roles)
      migrateUsers(db.users)
      db.roles = db.roles.map(normalizeRole)
      db.permissions = permissionCatalog()
    }
    checkAccess(db)
    requireAdmin(db, actor)
  })
}
