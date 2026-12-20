import { generateVirtualStatements, compareStatementLine } from '../engines/billing'
import type { DailyReport, ReportReview, DailyWorkOrder } from '../types/dailyReport'
import type { WarehouseTransaction, PurchaseRequest, VarianceDecision } from '../types/warehouse'
import type { ContractorStatement, StatementDeduction } from '../types/statement'
import type { RoleKey } from '../types/rbac'
import { seedAccess } from './seedAccess'
import { area, date, projectId, seedPlan } from './planning'

const time = (day: number, hour: number) => `2026-04-${day}T${hour}:00:00+03:30`
const sign = <R extends RoleKey>(role: R, day: number, hour: number) => ({
  role,
  userId: role,
  signedAt: time(day, hour),
  signatureUrl: '/demo/signatures/' + role,
})
function purchases(): PurchaseRequest[] {
  const request = (id: string, itemId: string, value: number, unit: string) => ({
    id,
    source: id === 'p1' ? ('stock' as const) : ('manual' as const),
    priority: id === 'p1' ? ('urgent' as const) : ('normal' as const),
    requiredBy: date(id === 'p1' ? 0 : 7),
    projectId,
    requestedBy: 'warehouseKeeper',
    requestedAt: time(10, 10),
    items: [{ itemId, quantity: { value, unit } }] as PurchaseRequest['items'],
  })
  const referral = { approval: sign('projectManager', 10, 11), procurementUserId: 'procurement' }
  const order = {
    ...referral,
    vendorName: 'مصالح البرز',
    unitPriceRial: 240000,
    expectedDelivery: date(2),
    proformaInvoiceUrl: '/demo/invoice/37',
    sentAt: time(10, 14),
  }
  return [
    { ...request('p1', 'glue', 500, 'کیلوگرم'), status: 'requested' },
    { ...request('p2', 'ceramic', 400, 'مترمربع'), ...referral, status: 'referred' },
    {
      ...request('p3', 'panel', 120, 'برگ'),
      ...order,
      proformaInvoiceUrl: '/demo/invoice/38',
      status: 'sent',
    },
    {
      ...request('p4', 'block', 4200, 'عدد'),
      ...order,
      status: 'received',
      receiptTransactionIds: ['in-block'],
    },
  ]
}
export function seedData() {
  const plan = seedPlan()
  const { tasks, items, contractors } = plan
  const transactions: WarehouseTransaction[] = items
    .filter((i) => i.onHand > 0)
    .map((i) => ({
      id: 'in-' + i.id,
      projectId,
      date: date(-5),
      warehouseKeeperId: 'warehouseKeeper',
      type: 'IN',
      itemId: i.id,
      quantity: { value: i.onHand, unit: i.unit },
      ...(i.id === 'block' ? { purchaseRequestId: 'p4' } : {}),
    }))
  const reviews: ReportReview[] = [
    {
      status: 'approved',
      approvals: [
        sign('siteSupervisor', 12, 16),
        sign('executiveManager', 12, 17),
        sign('projectControlManager', 12, 18),
      ],
    },
    {
      status: 'fieldApproved',
      approvals: [sign('siteSupervisor', 13, 16), sign('executiveManager', 13, 17)],
    },
    { status: 'submitted', approvals: [sign('siteSupervisor', 14, 16)] },
    { status: 'draft', approvals: [] },
  ]
  const workOrders: DailyWorkOrder[] = []
  const reports: DailyReport[] = reviews.map((review, i) => {
    const unitId = ['1A', '1B', '1common', '2A'][i]!
    const task = tasks.find((t) => t.location.unitId === unitId && t.wbsItemId === 'wall')!
    const contractor = contractors.find((c) => c.id === task.contractorId)!
    const day = date(i - 3)
    task.spaceReady = true
    if (i === 0) task.progressPercent = 100
    const material = task.requiredMaterials[0]!
    const txId = 'out-' + unitId
    transactions.push({
      ...material,
      id: txId,
      type: 'OUT',
      projectId,
      date: day,
      warehouseKeeperId: 'warehouseKeeper',
      unitId,
      floorId: task.location.floorId,
      taskId: task.id,
    })
    items.find((item) => item.id === material.itemId)!.onHand -= material.quantity.value
    workOrders.push({ projectId, date: day, supervisorId: 'siteSupervisor', taskIds: [task.id] })
    return {
      id: 'report-' + i,
      supervisorId: 'siteSupervisor',
      projectId,
      projectName: plan.projects[0]!.name,
      date: day,
      dayOfWeek: ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه'][i]!,
      review,
      engineerIds: ['siteSupervisor', 'executiveManager'],
      attendance: [
        {
          workerId: 'worker1',
          name: 'مجید رضایی',
          arrivalTime: '07:00',
          departureTime: '16:00',
          leftEarly: false,
        },
      ],
      workerActivities: [
        {
          workerId: 'worker1',
          description: 'حمل بلوک',
          location: task.location,
          quantity: material.quantity,
        },
      ],
      taskLogs: [
        {
          id: 'log-' + i,
          taskId: task.id,
          source: 'workOrder',
          trade: contractor.trade,
          contractorName: contractor.name,
          contractorId: contractor.id,
          workerCount: 3,
          hoursWorked: 8,
          description: 'اجرای دیوار پیرامونی پذیرایی و راهرو',
          location: task.location,
          quantity: i === 3 ? area(12) : task.volume,
          status: i === 3 ? 'inProgress' : 'completed',
          materialsConsumed: [
            { itemId: 'block', quantity: { unit: 'عدد', value: [250, 288, 240, 144][i]! } },
          ],
        },
      ],
      visits: [],
      meetings: [],
      warehouseTransactionIds: [txId],
      issues: { none: true },
      media: [],
    }
  })
  const rates = tasks.map((t) => ({
    taskId: t.id,
    projectId,
    contractorId: t.contractorId!,
    unit: t.volume.unit,
    unitPriceRial: 2400000,
  }))
  const statements: ContractorStatement[] = reports
    .flatMap((r) => generateVirtualStatements(r, rates))
    .map((line) => ({
      ...line,
      status: 'actual' as const,
      actual: compareStatementLine(line, {
        volume: area(24.5),
        approval: sign('technicalOffice', 13, 12),
        asBuiltDrawingUrl: '/demo/as-built/01',
      }).actual,
    }))
  return {
    ...plan,
    ...seedAccess(projectId),
    today: date(0),
    transactions,
    purchases: purchases(),
    reports,
    workOrders,
    rates,
    statements,
    statementDeductions: [] as StatementDeduction[],
    varianceDecisions: [] as VarianceDecision[],
  }
}
export type DemoData = ReturnType<typeof seedData>
