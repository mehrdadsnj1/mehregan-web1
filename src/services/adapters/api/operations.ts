import type { DailyReport } from '../../../types/dailyReport'
import type { ApiAdapter } from '../contract'
import { get, send } from './transport'

type Result<K extends keyof ApiAdapter> = Awaited<ReturnType<ApiAdapter[K]>>

export const supply = {
  openWarehouse: ({ projectId }) => get<Result<'openWarehouse'>>('openWarehouse', { projectId }),
  resourceReminders: ({ projectId, role }) =>
    !projectId || !['projectManager', 'warehouseKeeper'].includes(role)
      ? Promise.resolve([])
      : get<Result<'resourceReminders'>>('resourceReminders', { projectId }),
  checkIn: ({ projectId }, input) => send<Result<'checkIn'>>('checkIn', { projectId }, input),
  checkOut: ({ projectId }, input) => send<Result<'checkOut'>>('checkOut', { projectId }, input),
  checkConsumption: ({ taskId, id, location, materialsConsumed }, date) =>
    send<Result<'checkConsumption'>>(
      'checkConsumption',
      { taskId },
      { date, log: { id, location, materialsConsumed } },
    ),
  reviewVariance: (taskId, options) => send<Result<'reviewVariance'>>('reviewVariance', { taskId }, options),
  openProcurement: ({ projectId }) => get<Result<'openProcurement'>>('openProcurement', { projectId }),
  createPurchase: ({ projectId }, input) =>
    send<Result<'createPurchase'>>('createPurchase', { projectId }, input),
  referPurchase: ({ projectId }, id, procurementUserId, revision) =>
    send<Result<'referPurchase'>>('referPurchase', { projectId, id }, { procurementUserId }, revision),
  saveOrder: ({ projectId }, id, details, dispatch = false, revision) =>
    send<Result<'saveOrder'>>('saveOrder', { projectId, id }, { details, dispatch }, revision),
  receivePurchase: ({ projectId }, id, notes = '', revision) =>
    send<Result<'receivePurchase'>>('receivePurchase', { projectId, id }, { notes }, revision),
} satisfies Partial<ApiAdapter>

function persist(operation: 'saveDraft' | 'submitReport', projectId: string, report: DailyReport) {
  const { id, date, engineerIds, attendance, workerActivities, taskLogs, visits, meetings, issues, media } =
    report
  const revision = id ? (report.revision ?? 0) : undefined
  return send<DailyReport>(
    operation,
    { projectId },
    {
      id,
      revision,
      date,
      engineerIds,
      attendance,
      workerActivities,
      taskLogs,
      visits,
      meetings,
      issues,
      media,
    },
    revision,
  )
}

export const site = {
  openDailyReports: ({ projectId }) => get<Result<'openDailyReports'>>('openDailyReports', { projectId }),
  saveDraft: ({ projectId }, report) => persist('saveDraft', projectId, report),
  submitReport: ({ projectId }, report) => persist('submitReport', projectId, report),
  openApprovals: ({ projectId }) => get<Result<'openApprovals'>>('openApprovals', { projectId }),
  reviewReport: ({ projectId }, { reportId, ...input }) =>
    send<DailyReport>('reviewReport', { projectId, reportId }, input, input.revision),
  resolveVariance: ({ projectId }, input) =>
    send<Result<'resolveVariance'>>('resolveVariance', { projectId }, input, input.version),
  openStatements: ({ projectId }) => get<Result<'openStatements'>>('openStatements', { projectId }),
  recordAsBuilt: ({ projectId }, input) =>
    send<Result<'recordAsBuilt'>>(
      'recordAsBuilt',
      { projectId, id: input.statementId },
      input,
      input.revision,
    ),
  upsertStatementDeduction: ({ projectId }, input, revision) =>
    send<Result<'upsertStatementDeduction'>>(
      'upsertStatementDeduction',
      { projectId, id: input.varianceDecisionId },
      input,
      revision,
    ),
  finalizeStatements: ({ projectId }, input, revision) =>
    send<Result<'finalizeStatements'>>('finalizeStatements', { projectId }, input, revision),
  openDashboard: ({ projectId }) => get<Result<'openDashboard'>>('openDashboard', { projectId }),
} satisfies Partial<ApiAdapter>
