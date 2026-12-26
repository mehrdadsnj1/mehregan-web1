import { isValidJalaaliDate } from 'jalaali-js'
import { z } from 'zod'
import { expandBoq } from '../engines/boqExpansion'
import { setupVersion as currentSetupVersion } from '../types/project'
import { disciplines, spaceTypes } from '../types/wbs'
import { allSlices, slices, type Snapshot } from '../types/backup'
import { roleLabels } from '../types/rbac'
import { decisionLabels } from '../types/warehouse'
import { modules, permissionCatalog } from './permissions'

const text = z.string().min(1),
  num = z.number(),
  flag = z.boolean(),
  strings = z.array(text)
const jalali = z.string().regex(/^\d+\/\d+\/\d+$/)
const quantity = z.object({ value: num, unit: text })
const material = z.object({ itemId: text, quantity })
const location = z.object({ floorId: text, unitId: text, spaceId: text })
const roleId = z.union([z.enum(Object.keys(roleLabels)), z.string().regex(/^custom:[\w-]+$/)])
const image = z
  .string()
  .max(135000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/)
const approval = z.object({
  userId: text,
  role: z.enum(Object.keys(roleLabels)),
  signedAt: z.iso.datetime({ offset: true }),
  signatureUrl: text,
  remark: text.optional(),
})
const ordered = (signatures: { role: string; userId: string; signedAt: string }[]) =>
  new Set(signatures.map((a) => a.userId)).size === signatures.length &&
  signatures.every(
    (a, i) =>
      a.role === ['siteSupervisor', 'executiveManager', 'projectControlManager'][i] &&
      (i === 0 || Date.parse(a.signedAt) >= Date.parse(signatures[i - 1]!.signedAt)),
  )
const rule = z.union([
  material.extend({
    kind: z.enum(['tool', 'material']),
    perUnit: flag.optional(),
    notify: z.literal('warehouseKeeper'),
    leadTimeDays: num,
  }),
  z.object({ kind: z.literal('labor'), trade: text, notify: z.literal('projectManager'), leadTimeDays: num }),
  z.object({ kind: z.literal('activity'), predecessorId: text, leadTimeDays: num }),
])
const wbs = z.object({ id: text, code: text, name: text, parentId: text.nullable() })
const link = { type: z.enum(['FS', 'SS', 'FF']), lagDays: num }
const mode = z.enum(['serial', 'parallel'])
const count = z.int().positive()
const execution = z
  .object({
    crewContinuity: flag,
    maxCrews: count,
    specialties: z.array(
      z.object({ specialty: text, crews: count, maxCrews: count }).refine((s) => s.crews <= s.maxCrews),
    ),
  })
  .refine((e) => e.specialties.every((s) => s.crews <= e.maxCrews))
const project = { id: text, projectId: text }
const task = z.object({
  ...project,
  name: text,
  location,
  spaceName: text.optional(),
  volume: quantity,
  dailyRate: num,
  crews: num,
  maxCrews: num,
  crewOverride: flag.optional(),
  startOffset: z.int().nonnegative().optional(),
  durationOverride: count.optional(),
  removedPredecessors: strings.optional(),
  spaceReady: flag,
  progressPercent: num,
  status: z.enum(['in_progress', 'completed']).optional(),
  approvedQuantity: num.nonnegative().optional(),
  appliedReportIds: strings.refine((ids) => new Set(ids).size === ids.length).optional(),
  requiredMaterials: z.array(material),
})
const log = z.object({
  id: text,
  taskId: text,
  source: z.enum(['workOrder', 'extra']),
  wbsItemId: text.optional(),
  title: text.optional(),
  justification: text.optional(),
  notes: z.string().optional(),
  trade: text,
  contractorId: text,
  contractorName: text,
  workerCount: num,
  hoursWorked: num,
  description: text,
  location,
  quantity,
  status: z.enum(['started', 'inProgress', 'completed']),
  materialsConsumed: z.array(material),
}).refine((entry) => !entry.wbsItemId || (entry.source === 'extra' && entry.taskId.startsWith('extra:')))
const warehouseDate = jalali.refine((value) =>
  isValidJalaaliDate(...(value.split('/').map(Number) as [number, number, number])),
)
const stockLine = material.extend({ quantity: quantity.extend({ value: num.positive() }) })
const transaction = stockLine.extend({
  ...project,
  date: warehouseDate,
  warehouseKeeperId: text,
  documentNumber: text.optional(),
  notes: z.string().optional(),
})
const request = z.object({
  ...project,
  requestedBy: text,
  requestedAt: text,
  items: z.array(stockLine).nonempty(),
  code: text.optional(),
  priority: z.enum(['normal', 'urgent']).optional(),
  source: z.enum(['manual', 'stock', 'schedule']).optional(),
  taskId: text.optional(),
  requiredBy: warehouseDate.optional(),
  notes: z.string().optional(),
})
const referred = request.extend({
  approval: approval.extend({ role: z.literal('projectManager') }),
  procurementUserId: text,
  vendorName: z.string().optional(),
  invoiceRef: z.string().optional(),
  unitPriceRial: num.int().nonnegative().optional(),
  expectedDelivery: warehouseDate.optional(),
})
const sent = referred.extend({ vendorName: text, proformaInvoiceUrl: text.optional(), sentAt: text })
const amount = z.object({ volume: quantity, amountRial: num.nullable() })
const statement = z.object({
  ...project,
  revision: z.int().nonnegative().optional(),
  unitPriceRial: num.int().nonnegative().nullable().optional(),
  contractorId: text,
  taskId: text,
  virtual: amount.extend({
    reportId: text,
    taskLogId: text,
    taskStatus: z.literal('completed'),
    approvals: approval.array().length(3).refine(ordered),
    issuedAt: text,
  }),
})
const actual = amount.extend({
  asBuiltDrawingUrl: text,
  approval,
  measuredDate: warehouseDate.optional(),
  sheetNumber: z.string().optional(),
  remarks: z.string().optional(),
})
const permissions = [...permissionCatalog().map((p) => p.id), 'wbs.write']
const membership = { userId: text, projectId: text }
const tasks = z.array(
  z.discriminatedUnion('source', [
    task.extend({ source: z.literal('manual') }),
    task.extend({ source: z.literal('wbs'), wbsItemId: text }),
  ]),
)
const dependencies = z.array(
  z.object({
    ...link,
    predecessorTaskId: text,
    successorTaskId: text,
    source: z.enum(['layout', 'wbs', 'crewContinuity', 'manual', 'capacity']),
  }),
)
const schedule = z.array(
  z.object({
    taskId: text,
    startDate: jalali,
    finishDate: jalali,
    durationDays: num,
    isCritical: flag,
    es: num,
    ef: num,
    ls: num,
    lf: num,
    totalFloat: num,
  }),
)
export const reportSchema = z.object({
  ...project,
  supervisorId: text.optional(),
  revision: z.int().nonnegative().optional(),
  returns: z
    .array(
      z
        .object({
          revision: count,
          approvals: approval.array().min(1).max(2),
          returnedBy: approval,
          remarks: text.trim().min(1),
        })
        .refine((r) => ordered([...r.approvals, r.returnedBy])),
    )
    .optional(),
  projectName: text,
  date: warehouseDate,
  dayOfWeek: text,
  engineerIds: strings,
  attendance: z.array(
    z
      .object({
        workerId: text,
        name: text,
        arrivalTime: text,
        departureTime: text,
        leftEarly: flag,
        reason: text.optional(),
      })
      .refine((a) => !a.leftEarly || a.reason?.trim()),
  ),
  workerActivities: z.array(z.object({ workerId: text, description: text, location, quantity })),
  taskLogs: log.array(),
  visits: strings,
  meetings: strings,
  warehouseTransactionIds: strings,
  issues: z.union([
    z.object({ none: z.literal(true) }),
    z.object({ none: z.literal(false), items: strings.nonempty() }),
  ]),
  media: z
    .array(
      z.object({
        id: text,
        imageUrl: z.union([image, z.string().regex(/^\/demo\/[\w./-]+$/)]),
        caption: z.string(),
        location,
        taskId: text.optional(),
      }),
    )
    .max(4),
  review: z
    .object({
      status: z.enum(['draft', 'returned', 'submitted', 'fieldApproved', 'approved']),
      remarks: text.optional(),
      approvals: approval.array(),
    })
    .refine(
      (r) =>
        (r.status !== 'returned' || !!r.remarks?.trim()) &&
        r.approvals.length ===
          { draft: 0, returned: 0, submitted: 1, fieldApproved: 2, approved: 3 }[r.status] &&
        ordered(r.approvals),
    ),
})
const shape = {
  wbs: z.array(
    z.discriminatedUnion('kind', [
      wbs.extend({ kind: z.literal('group'), discipline: z.enum(disciplines).optional() }),
      wbs.extend({
        kind: z.literal('activity'),
        unit: text,
        specialty: text.optional(),
        spaceTypes: z.enum(spaceTypes).array().optional(),
        productivity: z.object({
          averageDailyRate: num,
          minimumDailyRate: num,
          baseCrew: z.array(z.object({ trade: text, count: num })),
        }),
        prerequisites: rule.array(),
      }),
    ]),
  ),
  links: z.array(z.object({ ...link, predecessorId: text, successorId: text })),
  projects: z
    .array(
      z.object({
        id: text,
        name: text,
        startDate: jalali,
        startISO: z.iso.date().optional(),
        code: text.optional(),
        location: z.string().optional(),
        description: z.string().optional(),
        execution: execution.optional(),
        targetDurationDays: count.optional(),
        scheduleRevision: z.int().nonnegative().optional(),
        baseline: z
          .object({
            ...project,
            version: count,
            revision: z.int().nonnegative(),
            activities: tasks,
            tasks: schedule,
            dependencies,
            durationDays: count,
            issuedAt: z.iso.datetime(),
            approval: z.object({
              role: roleId,
              userId: text,
              signedAt: z.iso.datetime(),
              signatureUrl: text.optional(),
            }),
          })
          .optional(),
        unitTypes: z.array(
          z.object({
            id: text,
            name: text,
            kind: z.enum(['private', 'common']),
            copiedFromId: text.optional(),
            area: num.nonnegative().optional(),
            spaces: z.array(
              z.object({
                id: text,
                name: text,
                type: z.enum(spaceTypes).optional(),
                number: num,
                sortOrder: z.int().nonnegative().optional(),
                wbsItemIds: strings,
              }),
            ),
          }),
        ),
        floorGroups: z.array(
          z.object({
            id: text,
            floorMode: mode,
            overlapDays: z.int().nonnegative().optional(),
            unitMode: mode,
            unitsPerFloor: z.array(z.object({ unitTypeId: text, count: num })),
            floors: z.array(
              z.object({
                id: text,
                number: num,
                label: text.optional(),
                units: z.array(z.object({ id: text, label: text, unitTypeId: text })),
              }),
            ),
          }),
        ),
        boq: z.array(z.object({ unitTypeId: text, spaceId: text, wbsItemId: text, quantity })),
        selectionHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
        matrixRevision: count.optional(),
        boqOverrides: z
          .array(
            location.extend({
              wbsItemId: text,
              quantity: quantity.extend({ value: num.nonnegative() }),
            }),
          )
          .optional(),
      }),
    )
    .nonempty(),
  tasks,
  dependencies,
  schedule,
  reports: reportSchema.array(),
  varianceDecisions: z.array(
    z.object({
      ...project,
      floorId: text,
      unitId: text,
      spaceId: text,
      taskId: text,
      contractorId: text,
      itemId: text,
      unit: text,
      issued: num.nonnegative(),
      reported: num.nonnegative(),
      variance: num,
      variancePercent: num.nullable(),
      threshold: num.min(0).max(100),
      through: warehouseDate,
      decision: z.enum(Object.keys(decisionLabels)),
      explanation: text.trim().min(1),
      approval: approval.extend({ role: z.literal('projectManager') }),
    }),
  ),
  workOrders: z.array(z.object({ projectId: text, supervisorId: text, date: jalali, taskIds: strings })),
  items: z.array(
    z.object({
      ...project,
      name: text,
      kind: z.enum(['material', 'tool']),
      unit: text,
      onHand: num,
      reorderThreshold: num,
      leadTimeDays: num,
    }),
  ),
  transactions: z.array(
    z.discriminatedUnion('type', [
      transaction.extend({ type: z.literal('IN'), purchaseRequestId: text.optional() }),
      transaction.extend({
        type: z.literal('OUT'),
        unitId: text,
        taskId: text,
        floorId: text.optional(),
        recipient: text.optional(),
      }),
    ]),
  ),
  purchases: z.array(
    z.discriminatedUnion('status', [
      request.extend({ status: z.literal('requested') }),
      referred.extend({ status: z.literal('referred') }),
      sent.extend({ status: z.literal('sent') }),
      sent.extend({ status: z.literal('received'), receiptTransactionIds: strings.nonempty() }),
    ]),
  ),
  statements: z.array(
    z.discriminatedUnion('status', [
      statement.extend({ status: z.literal('virtual') }),
      statement.extend({ status: z.literal('actual'), actual }),
      statement.extend({
        status: z.literal('finalApproved'),
        actual,
        final: z.object({
          approval,
          source: z.enum(['actual', 'virtual', 'manual']),
          adjustment: amount.optional(),
          finalizedAtJalali: warehouseDate.optional(),
          deductionIds: strings.optional(),
          deductionTotalRial: num.int().nonnegative().optional(),
          netPayableRial: num.int().optional(),
          remarks: z.string().optional(),
        }),
      }),
    ]),
  ),
  statementDeductions: z.array(
    z.object({
      ...project,
      varianceDecisionId: text,
      contractorId: text,
      taskId: text,
      amountRial: num.int().nonnegative(),
      confirmedBy: text,
      confirmedRole: z.enum(['technicalOffice', 'projectManager']),
      confirmedAt: z.iso.datetime({ offset: true }),
      remarks: z.string().optional(),
      lockedByStatementId: text.optional(),
    }),
  ),
  contractors: z.array(z.object({ id: text, name: text, trade: text })),
  rates: z.array(
    z.object({ taskId: text, projectId: text, contractorId: text, unit: text, unitPriceRial: num }),
  ),
  users: z
    .array(
      z.object({
        id: text,
        fullName: text,
        username: z.string().min(1).optional(),
        passwordHash: z.string().min(1).optional(),
        passwordSalt: z.string().min(1).optional(),
        isActive: flag.optional(),
        mustChangePassword: flag.optional(),
        lastLoginAt: z.string().optional(),
        roleIds: roleId.array(),
        phone: z.string().optional(),
        email: z.string().optional(),
        avatarUrl: image.optional(),
        signatureUrl: image.optional(),
        preferences: z.object({ critical: flag, reports: flag, variance: flag, weekly: flag }).optional(),
      }),
    )
    .nonempty(),
  roles: z.array(
    z.object({ id: roleId, name: text, landing: text, permissionIds: z.enum(permissions).array() }),
  ),
  members: z.array(z.object({ ...membership, roleIds: roleId.array().nonempty() })),
  presence: z.array(
    z.object({
      ...membership,
      online: flag,
      status: z.enum(['online', 'busy', 'offline']).optional(),
      lastSeenAt: text,
      activity: z.string().optional(),
    }),
  ),
  permissions: z.array(z.object({ id: z.enum(permissions), domain: text, action: text })),
  disabledModules: z.array(z.enum(modules.filter((m) => m.id !== 'settings').map((m) => m.id))),
}
const envelope = z.strictObject({
  version: z.literal(1),
  setupVersion: z.int().positive().max(currentSetupVersion).optional(),
  id: text,
  createdBy: text,
  createdAt: z.iso.datetime(),
  domains: z.enum(allSlices).array().nonempty(),
  data: z.strictObject(shape).partial(),
})
function validateSnapshotStructure(input: unknown): asserts input is Snapshot {
  const result = envelope.safeParse(input)
  if (!result.success) throw new Error('ساختار یا نسخه فایل پشتیبان معتبر نیست.')
  const { domains, data, setupVersion } = result.data
  if (data.purchases && data.transactions) {
    const documents = new Map(data.transactions.map((t) => [t.id, t]))
    const requests = new Map(data.purchases.map((p) => [p.id, p]))
    const invalid = 'ارتباط درخواست خرید و سند انبار معتبر نیست.'
    if (documents.size !== data.transactions.length || requests.size !== data.purchases.length)
      throw new Error(invalid)
    for (const request of data.purchases) {
      if (
        (request.status === 'sent' || request.status === 'received') &&
        !request.invoiceRef &&
        !request.proformaInvoiceUrl
      )
        throw new Error(invalid)
      if (request.status !== 'received') continue
      const ids = request.receiptTransactionIds
      if (new Set(ids).size !== ids.length || ids.length !== request.items.length) throw new Error(invalid)
      for (const id of ids) {
        const receipt = documents.get(id)
        if (
          receipt?.type !== 'IN' ||
          receipt.projectId !== request.projectId ||
          receipt.purchaseRequestId !== request.id
        )
          throw new Error(invalid)
      }
    }
    for (const tx of data.transactions) {
      if (tx.type !== 'IN' || !tx.purchaseRequestId) continue
      const request = requests.get(tx.purchaseRequestId)
      if (request?.status !== 'received' || !request.receiptTransactionIds.includes(tx.id))
        throw new Error(invalid)
    }
  }
  const keys = domains
    .flatMap((id) => [...slices[id].keys])
    .filter(
      (k) =>
        (k !== 'varianceDecisions' || (setupVersion ?? 0) >= 5 || data.varianceDecisions) &&
        (k !== 'statementDeductions' || (setupVersion ?? 0) >= 7 || data.statementDeductions),
    )
  if (
    new Set(domains).size !== domains.length ||
    Object.keys(data).length !== keys.length ||
    keys.some((k) => !data[k])
  )
    throw new Error('محتوای نسخه پشتیبان با بخش‌های اعلام‌شده مطابقت ندارد.')
}

export function validateSnapshot(input: unknown): asserts input is Snapshot {
  validateSnapshotStructure(input)
  for (const project of input.data.projects ?? []) {
    if (project.boqOverrides?.length) expandBoq(project, true)
  }
}
