import { dashboardMetrics } from '../engines/dashboardMetrics'
import { floorLabel, projectFloors } from '../engines/ganttLayout'
import { purchaseRisk } from '../engines/procurementRules'
import type { Actor } from '../types/rbac'
import { inspect } from './mockDb'
import { canSupply, requireSupply } from './supply'
import { operationalSchedule } from './schedule'
import { dailyWorkspace } from './dailyReports'
import { varianceRows, warehouseAlerts } from './warehouse'

export function openDashboard(actor: Actor) {
  const db = inspect()
  requireSupply(db, actor, 'dashboard.read')
  if (db.users.find((u) => u.id === actor.userId)?.isActive === false)
    throw new Error('حساب کاربری غیرفعال است.')
  const { projectId } = actor
  const project = db.projects.find((p) => p.id === projectId)!
  const here = (row: { projectId: string }) => row.projectId === projectId
  const can = (domain: string) => canSupply(db, actor, domain + '.read')
  const warehouse = can('warehouse')
  const daily = can('dailyReports')
  const reviews = warehouse && daily && can('reviews')
  const purchasing = can('procurement')
  const gantt = can('gantt')
  const billing = can('statements')

  // One snapshot for the whole page. Only authorized, project-local inputs reach the aggregator.
  const items = warehouse || purchasing ? db.items.filter(here) : []
  const itemNames = new Map(items.map((item) => [item.id, item.name]))
  const scoped = {
    ...db,
    projects: [project],
    tasks: db.tasks.filter(here),
    items,
    transactions: warehouse ? db.transactions.filter(here) : [],
    reports: daily ? db.reports.filter(here) : [],
  }
  const rows = gantt || purchasing || warehouse ? operationalSchedule(scoped) : []
  const starts = new Map(rows.map(({ task, timing }) => [task.id, timing.startDate]))
  const locations = new Map(rows.map(({ task }) => [task.id, task.location]))
  const floors = new Map(projectFloors(project).map((floor) => [floor.id, floor]))
  const alerts = warehouse ? warehouseAlerts(scoped) : null
  const low = new Set(alerts?.stock.map((alert) => alert.itemId))
  const statements = billing ? db.statements.filter(here) : []
  const deductions = billing ? db.statementDeductions.filter(here) : []
  const priced = new Set(deductions.map((d) => d.varianceDecisionId))
  const contractorIds = new Set(statements.map((s) => s.contractorId))
  const metrics = dashboardMetrics({
    project,
    today: db.today,
    itemNames,
    schedule: gantt ? rows : null,
    warehouse: alerts
      ? {
          shortages: alerts.shortages.map((row) => {
            const floor = floors.get(locations.get(row.taskId)?.floorId ?? '')
            const unit = floor?.units.find((u) => u.id === row.unitId)
            const place = [floor && floorLabel(floor), unit?.label].filter(Boolean).join(' · ')
            return { ...row, place, unit: row.quantity.unit }
          }),
          stock: items.filter((item) => low.has(item.id)),
          movements: scoped.transactions,
        }
      : null,
    reports: daily ? scoped.reports : null,
    reviews: reviews
      ? {
          variances: varianceRows(dailyWorkspace(scoped, actor), db.varianceDecisions.filter(here)).filter(
            (row) => row.classification === 'discrepancy' && row.requiresPmDecision,
          ),
          reviewer: canSupply(db, actor, 'dailyReports.approve') ? actor : null,
        }
      : null,
    purchases: purchasing
      ? db.purchases.filter(here).map((request) => ({
          request,
          title: request.items.map((i) => itemNames.get(i.itemId) ?? i.itemId).join('، '),
          risk: purchaseRisk(request, db.today, request.taskId ? starts.get(request.taskId) : undefined),
        }))
      : null,
    billing: billing
      ? {
          statements,
          deductions,
          contractors: new Map(
            db.contractors.filter((c) => contractorIds.has(c.id)).map((c) => [c.id, c.name]),
          ),
          unpricedDeductions: db.varianceDecisions.filter(
            (d) => here(d) && d.decision === 'deductFromStatement' && !priced.has(d.id),
          ).length,
        }
      : null,
  })
  return { ...metrics, canSetup: can('projects') }
}
export type DashboardData = ReturnType<typeof openDashboard>
