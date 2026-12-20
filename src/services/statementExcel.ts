import { computeStatementMetrics, type StatementStage } from '../engines/billing'
import { downloadWorkbook, writeWorkbook, type Sheet } from '../utils/excel'
import type { DeductionRow, StatementRow, StatementsWorkspace } from './statements'

const stageLabels: Record<StatementStage, string> = {
  virtual: 'مجازی / در انتظار برداشت',
  actual: 'برداشت ثبت‌شده (منطبق)',
  discrepancy: 'دارای اختلاف',
  finalApproved: 'تأیید نهایی و قفل‌شده',
}

const sourceLabels = {
  virtual: 'مجازی',
  actual: 'واقعی (دفتر فنی)',
  manual: 'اصلاح دستی مدیر پروژه',
} as const

export const STATEMENT_SHEET_NAMES = [
  'خلاصه صورت‌وضعیت',
  'تطابق ردیف‌ها',
  'کسورات مغایرت مصالح',
] as const

export async function buildStatementsWorkbook(
  workspace: StatementsWorkspace,
  rows: StatementRow[],
  deductions: DeductionRow[],
  scopeLabel = 'همه پیمانکاران',
): Promise<ArrayBuffer> {
  const confirmed = deductions
    .filter((d) => d.deduction)
    .map((d) => ({ id: d.deduction!.id, amountRial: d.deduction!.amountRial }))
  const metrics = computeStatementMetrics(
    rows.map((r) => r.statement),
    confirmed,
  )

  const summarySheet: Sheet = {
    name: STATEMENT_SHEET_NAMES[0],
    headers: ['شاخص مالی', 'مقدار', 'واحد / توضیح'],
    rows: [
      ['نام پروژه', workspace.projectName, ''],
      ['محدوده گزارش', scopeLabel, ''],
      ['تاریخ تهیه گزارش', workspace.today, 'شمسی'],
      ['مجموع صورت‌وضعیت مجازی', metrics.virtualTotalRial, 'ریال'],
      ['مجموع صورت‌وضعیت واقعی (برداشت دفتر فنی)', metrics.actualTotalRial, 'ریال'],
      ['جمع ناخالص انتخابی / تطبیق‌شده', metrics.grossPayableRial, 'ریال'],
      ['جمع کسورات مغایرت مصالح (تأییدشده)', metrics.deductionTotalRial, 'ریال'],
      [
        'خالص قابل پرداخت',
        metrics.netPayableRial,
        metrics.isContractorDebtor ? 'ریال (مانده بدهکار پیمانکار)' : 'ریال',
      ],
      ['تعداد کل ردیف‌ها', rows.length, 'ردیف'],
      ['تأیید نهایی و قفل‌شده', metrics.finalizedCount, 'ردیف'],
      ['دارای اختلاف حجمی', metrics.discrepancyCount, 'ردیف'],
      ['در انتظار برداشت دفتر فنی', metrics.virtualCount, 'ردیف'],
    ],
  }

  const linesSheet: Sheet = {
    name: STATEMENT_SHEET_NAMES[1],
    headers: [
      'کد WBS',
      'فعالیت',
      'محل اجرا',
      'پیمانکار',
      'رشته',
      'واحد',
      'بهای واحد (ریال)',
      'حجم مجازی',
      'مبلغ مجازی (ریال)',
      'حجم واقعی (As-Built)',
      'مبلغ واقعی (ریال)',
      'اختلاف حجم',
      'درصد اختلاف',
      'اختلاف ریالی',
      'شماره برگه برداشت',
      'تاریخ برداشت',
      'وضعیت تطابق',
      'مبنای نهایی',
      'خالص ردیف (ریال)',
    ],
    rows: rows.map((row) => {
      const s = row.statement
      return [
        row.wbsCode,
        row.activityName,
        row.placeLabel,
        row.contractorName,
        row.specialty,
        s.virtual.volume.unit,
        s.unitPriceRial ?? 0,
        s.virtual.volume.value,
        s.virtual.amountRial ?? 0,
        s.status !== 'virtual' ? s.actual.volume.value : '',
        s.status !== 'virtual' ? (s.actual.amountRial ?? 0) : '',
        row.variance ? row.variance.volume.value : '',
        row.variance?.percent !== null && row.variance?.percent !== undefined
          ? Number(row.variance.percent.toFixed(2))
          : '',
        row.variance?.amountRial ?? '',
        s.status !== 'virtual' ? (s.actual.sheetNumber ?? s.actual.asBuiltDrawingUrl) : '',
        s.status !== 'virtual' ? (s.actual.measuredDate ?? '') : '',
        stageLabels[row.stage],
        s.status === 'finalApproved' ? sourceLabels[s.final.source] : '—',
        row.lineNetPayableRial ?? 0,
      ]
    }),
  }

  const deductionsSheet: Sheet = {
    name: STATEMENT_SHEET_NAMES[2],
    headers: [
      'پیمانکار',
      'فعالیت',
      'محل اجرا',
      'مصالح',
      'خروجی انبار',
      'مصرف گزارش‌شده',
      'اختلاف مصرف',
      'واحد',
      'تاریخ ممیزی',
      'شرح حکم مدیر پروژه (گام ۳.۷)',
      'مبلغ کسر تأییدشده (ریال)',
      'وضعیت اعمال',
    ],
    rows: deductions.map((d) => [
      d.contractorName,
      d.activityName,
      d.placeLabel,
      d.materialName,
      d.issued,
      d.reported,
      d.variance,
      d.unit,
      d.through,
      d.explanation,
      d.amountRial ?? 'تعیین‌تکلیف‌نشده',
      d.isLocked ? 'قفل‌شده در صورت‌وضعیت نهایی' : d.isConfirmed ? 'تأییدشده (آماده اعمال)' : 'در انتظار تعیین مبلغ',
    ]),
  }

  return writeWorkbook([summarySheet, linesSheet, deductionsSheet])
}

export async function exportStatementsExcel(
  workspace: StatementsWorkspace,
  rows: StatementRow[],
  deductions: DeductionRow[],
  scopeLabel?: string,
) {
  const buffer = await buildStatementsWorkbook(workspace, rows, deductions, scopeLabel)
  const datePart = workspace.today.replace(/\//g, '-')
  downloadWorkbook(buffer, `mehregan-statements-${datePart}.xlsx`)
}
