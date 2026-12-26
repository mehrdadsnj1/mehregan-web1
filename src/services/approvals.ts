import { uuid } from '../utils/crypto'
import { hasOwn } from '../utils/browser'
import { applyProgress, canReview, requirePersian } from '../engines/approvalRules'
import { validateDailyReport } from '../engines/dailyReportRules'
import { decisionLabels, type VarianceDecision } from '../types/warehouse'
import type { Actor, RoleKey } from '../types/rbac'
import { dailyWorkspace } from './dailyReports'
import { inspect, reviewTransaction, type Database } from './mockDb'
import { requireSupply } from './supply'
import { applyVirtualStatements } from './statements'
import { reportSchema } from './backupSchema'
import { varianceRows } from './warehouse'

function workspace(db: Database, actor: Actor) {
  requireSupply(db, actor, 'reviews.read')
  requireSupply(db, actor, 'warehouse.read')
  return dailyWorkspace(db, actor)
}

export function openApprovals(actor: Actor) {
  const db = inspect()
  const data = workspace(db, actor)
  return {
    ...data,
    reports: data.reports.filter((r) => r.review.status !== 'draft'),
    variances: varianceRows(data, db.varianceDecisions),
  }
}
export type ReviewWorkspace = ReturnType<typeof openApprovals>
export type VarianceRow = ReviewWorkspace['variances'][number]

function signature<R extends RoleKey>(db: Database, userId: string, role: R, remark?: string) {
  const user = db.users.find((u) => u.id === userId)!
  return {
    userId,
    role,
    signedAt: new Date().toISOString(),
    signatureUrl: user.signatureUrl || '/demo/signatures/' + userId,
    ...(remark && { remark }),
  }
}
export interface ReviewInput {
  reportId: string
  revision: number
  action: 'approve' | 'return'
  remark?: string
}
export function reviewReport(actor: Actor, input: ReviewInput) {
  const { reportId, revision, action, remark } = input
  return reviewTransaction((db) => {
    const data = workspace(db, actor)
    requireSupply(db, actor, 'dailyReports.approve')
    const report = data.reports.find((r) => r.id === reportId)
    if (!report || (report.revision ?? 0) !== revision)
      throw new Error('گزارش تغییر کرده است. دوباره بررسی کنید.')
    const review = report.review
    if (!canReview(actor, report) || (review.status !== 'submitted' && review.status !== 'fieldApproved'))
      throw new Error('مجوز بررسی این مرحله را ندارید یا گزارش قبلاً بررسی شده است.')
    if (!reportSchema.safeParse(report).success || review.approvals[0].userId !== report.supervisorId)
      throw new Error('مشخصات ثبت‌کننده یا زنجیره امضاها معتبر نیست.')
    report.revision = revision + 1
    if (action === 'return') {
      const remarks = requirePersian(remark ?? '')
      const role = review.status === 'submitted' ? 'executiveManager' : 'projectControlManager'
      const returnedBy = signature(db, actor.userId, role)
      report.returns = [
        ...(report.returns ?? []),
        { revision: report.revision, approvals: review.approvals, returnedBy, remarks },
      ]
      report.review = { status: 'returned', remarks, approvals: [] }
    } else if (action === 'approve') {
      const others = data.reports.filter((r) => r.id !== report.id)
      validateDailyReport({ ...data, reports: others }, report, true)
      if (review.status === 'submitted') {
        report.review = {
          status: 'fieldApproved',
          approvals: [...review.approvals, signature(db, actor.userId, 'executiveManager', remark?.trim())],
        }
      } else {
        report.review = {
          status: 'approved',
          approvals: [
            ...review.approvals,
            signature(db, actor.userId, 'projectControlManager', remark?.trim()),
          ],
        }
        const completed = applyProgress(db.tasks, report, others)
        applyVirtualStatements(db, report, completed)
      }
    } else throw new Error('عملیات نامعتبر است.')
    if (!reportSchema.safeParse(report).success) throw new Error('ترتیب یا زمان امضاها معتبر نیست.')
    return report
  })
}

export interface ResolutionInput {
  id: string
  version: string
  decision: VarianceDecision['decision']
  explanation: string
}
export function resolveVariance(actor: Actor, input: ResolutionInput) {
  const { id, version, decision, explanation } = input
  return reviewTransaction((db) => {
    if (actor.role !== 'projectManager') throw new Error('فقط مدیر پروژه مجاز به ثبت تصمیم است.')
    requireSupply(db, actor, 'reviews.approve')
    const data = workspace(db, actor)
    const row = varianceRows(data, db.varianceDecisions).find((v) => v.id === id)
    if (!row?.requiresPmDecision || row.version !== version)
      throw new Error('مغایرت تغییر کرده یا قبلاً تعیین تکلیف شده است.')
    if (
      !hasOwn(decisionLabels, decision) ||
      (decision === 'deductFromStatement' && row.contractorId === 'site')
    )
      throw new Error('تصمیم برای این فعالیت معتبر نیست.')
    const record: VarianceDecision = {
      id: uuid(),
      projectId: actor.projectId,
      floorId: row.floorId,
      unitId: row.unitId,
      spaceId: row.spaceId,
      taskId: row.taskId,
      contractorId: row.contractorId,
      itemId: row.itemId,
      unit: row.unit,
      issued: row.issued,
      reported: row.reported,
      variance: row.variance,
      variancePercent: row.variancePercent,
      threshold: row.threshold,
      through: row.to,
      decision,
      explanation: requirePersian(explanation),
      approval: signature(db, actor.userId, 'projectManager'),
    }
    db.varianceDecisions.push(record)
    return record
  })
}
