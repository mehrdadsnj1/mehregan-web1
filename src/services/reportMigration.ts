import type { DemoData } from './seedData'

export function migrateReportLinks(db: DemoData) {
  for (const r of db.reports) {
    const order = db.workOrders.find(
      (w) =>
        w.projectId === r.projectId &&
        w.date === r.date &&
        r.taskLogs.some((log) => w.taskIds.includes(log.taskId)),
    )
    const owner = r.review.approvals[0]?.userId ?? order?.supervisorId
    if (owner) r.supervisorId ??= owner
  }
  for (const tx of db.transactions) {
    if (tx.type !== 'OUT' || tx.floorId) continue
    const tasks = db.tasks.filter(
      (t) => t.projectId === tx.projectId && t.id === tx.taskId && t.location.unitId === tx.unitId,
    )
    if (tasks.length === 1) tx.floorId = tasks[0]!.location.floorId
  }
}
