import { beforeEach, describe, expect, it, vi } from 'vitest'
import ExcelJS from 'exceljs'
import { computeStatementMetrics } from '../src/engines/billing'
import { openApprovals, resolveVariance, reviewReport } from '../src/services/approvals'
import { createSnapshot, restoreSnapshot } from '../src/services/backup'
import { inspect, resetDemoData, save } from '../src/services/mockDb'
import {
  finalizeStatements,
  openStatements,
  recordAsBuilt,
  upsertStatementDeduction,
} from '../src/services/statements'
import { buildStatementsWorkbook, STATEMENT_SHEET_NAMES } from '../src/services/statementExcel'
import { projectId } from '../src/services/planning'
import type { Actor, RoleKey } from '../src/types/rbac'

const asRole = (role: RoleKey): Actor => ({ userId: role, role, projectId })

function storageMock() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  }
}

beforeEach(async () => {
  await resetDemoData()
})

describe('Step 3.8 — Contractor Virtual vs. Actual Statements & Reconciliation', () => {
  it('surfaces Step 3.7 approved virtual statements and records Technical Office As-Built with exact variance math', async () => {
    // Stage 3 approve report-1 (currently fieldApproved, unit 1B) to generate a new virtual statement
    const before = openStatements(asRole('technicalOffice'))
    expect(before.rows.length).toBe(1)

    await reviewReport(asRole('projectControlManager'), {
      reportId: 'report-1',
      revision: 0,
      action: 'approve',
      remark: 'تأیید نهایی کنترل پروژه',
    })

    const afterApprove = openStatements(asRole('technicalOffice'))
    expect(afterApprove.rows.length).toBe(2)
    const virtualRow = afterApprove.rows.find((r) => r.stage === 'virtual')!
    expect(virtualRow).toBeDefined()
    expect(virtualRow.statement.status).toBe('virtual')
    expect(virtualRow.variance).toBeNull()

    // Technical Office enters As-Built with a negative variance (-2 m2)
    const virtualVol = virtualRow.statement.virtual.volume.value
    const measuredVol = virtualVol - 2
    const updated = await recordAsBuilt(asRole('technicalOffice'), {
      statementId: virtualRow.statement.id,
      revision: virtualRow.statement.revision ?? 0,
      volumeValue: measuredVol,
      measuredDate: '۱۴۰۵/۱/۲۶',
      sheetNumber: 'AB-1405-02',
      remarks: 'برداشت میدانی دیوارکشی واحد ۱B',
    })

    expect(updated.status).toBe('actual')
    expect(updated.revision).toBe(1)
    expect(updated).toMatchObject({ actual: { measuredDate: '1405/1/26' } })

    const refreshed = openStatements(asRole('technicalOffice'))
    const row = refreshed.rows.find((r) => r.statement.id === virtualRow.statement.id)!
    expect(row.stage).toBe('discrepancy')
    expect(row.variance?.volume.value).toBe(-2)
    expect(row.variance?.amountRial).toBe(-2 * (row.statement.unitPriceRial ?? 0))
    expect(row.statement.status === 'actual' && row.statement.actual.sheetNumber).toBe('AB-1405-02')
  })

  it('surfaces Step 3.7 PM deductFromStatement decisions, computes exact signed Net Payable without clamping, and never mutates varianceDecisions', async () => {
    const reviews = openApprovals(asRole('projectManager'))
    const vRow = reviews.variances.find((v) => v.requiresPmDecision && v.contractorId !== 'site')!
    expect(vRow).toBeDefined()

    const decision = await resolveVariance(asRole('projectManager'), {
      id: vRow.id,
      version: vRow.version,
      decision: 'deductFromStatement',
      explanation: 'کسر پرت غیرمجاز بلوک از صورت‌وضعیت پیمانکار',
    })
    const snapshotBefore = structuredClone(inspect().varianceDecisions)

    const ws1 = openStatements(asRole('technicalOffice'))
    const ded = ws1.deductions.find((d) => d.varianceDecisionId === decision.id)!
    expect(ded).toBeDefined()
    expect(ded.isConfirmed).toBe(false)
    expect(ded.amountRial).toBeNull()

    // Confirm deduction larger than gross to test exact negative Net Payable (no silent clamping to 0)
    const hugeDeduction = 100_000_000
    await upsertStatementDeduction(asRole('technicalOffice'), {
      varianceDecisionId: decision.id,
      amountRial: hugeDeduction,
      remarks: 'برآورد جریمه مصالح',
    })

    const ws2 = openStatements(asRole('projectManager'))
    expect(ws2.metrics.deductionTotalRial).toBe(hugeDeduction)
    expect(ws2.metrics.netPayableRial).toBe(ws2.metrics.grossPayableRial - hugeDeduction)
    expect(ws2.metrics.netPayableRial).toBeLessThan(0)
    expect(ws2.metrics.isContractorDebtor).toBe(true)

    // Verify Step 3.7 varianceDecisions audit trail was NOT mutated
    expect(inspect().varianceDecisions).toEqual(snapshotBefore)
  })

  it('atomically finalizes and locks statements, prevents post-lock edits, rejects stale revisions, and prevents double-deduction', async () => {
    // Create a PM deduction for the seeded statement's task
    const reviews = openApprovals(asRole('projectManager'))
    const vRow = reviews.variances.find((v) => v.requiresPmDecision && v.contractorId !== 'site')!
    const decision = await resolveVariance(asRole('projectManager'), {
      id: vRow.id,
      version: vRow.version,
      decision: 'deductFromStatement',
      explanation: 'کسر مصالح مازاد مصرف‌شده',
    })
    const dedRecord = await upsertStatementDeduction(asRole('projectManager'), {
      varianceDecisionId: decision.id,
      amountRial: 1_200_000,
    })

    const ws = openStatements(asRole('projectManager'))
    const target = ws.rows[0]!
    expect(target.statement.status).toBe('actual')

    // Reject stale revision
    await expect(
      finalizeStatements(asRole('projectManager'), {
        items: [{ statementId: target.statement.id, revision: 99, decision: { source: 'actual' } }],
      }),
    ).rejects.toThrow('تغییر کرده')

    // Atomic finalization succeeds
    const [locked] = await finalizeStatements(asRole('projectManager'), {
      items: [
        {
          statementId: target.statement.id,
          revision: target.statement.revision ?? 0,
          decision: { source: 'actual' },
        },
      ],
      remarks: 'تصویب نهایی صورت‌وضعیت دوره اول',
    })
    expect(locked!.status).toBe('finalApproved')
    expect(locked!.revision).toBe(1)
    if (locked!.status === 'finalApproved') {
      expect(locked!.final.deductionIds).toContain(dedRecord.id)
      expect(locked!.final.deductionTotalRial).toBe(1_200_000)
      expect(locked!.final.netPayableRial).toBe((locked!.actual.amountRial ?? 0) - 1_200_000)
    }

    // Deduction is now locked to this statement and cannot be edited or double-deducted
    await expect(
      upsertStatementDeduction(asRole('projectManager'), {
        varianceDecisionId: decision.id,
        amountRial: 500_000,
      }),
    ).rejects.toThrow('قفل شده')

    // Post-lock As-Built edit is rejected
    await expect(
      recordAsBuilt(asRole('technicalOffice'), {
        statementId: target.statement.id,
        revision: locked!.revision ?? 1,
        volumeValue: 20,
        measuredDate: '1405/1/26',
        sheetNumber: 'AB-LOCK',
      }),
    ).rejects.toThrow('قفل شده')

    // Duplicate finalization is rejected
    await expect(
      finalizeStatements(asRole('projectManager'), {
        items: [{ statementId: target.statement.id, revision: 1, decision: { source: 'actual' } }],
      }),
    ).rejects.toThrow('قبلاً تأیید نهایی')

    // Metrics deduplicate by deduction id
    const m = computeStatementMetrics(
      [locked!],
      [
        { id: dedRecord.id, amountRial: 1_200_000 },
        { id: dedRecord.id, amountRial: 1_200_000 },
      ],
    )
    expect(m.deductionTotalRial).toBe(1_200_000)
  })

  it('generates a valid 3-sheet Persian Excel reconciliation workbook via ExcelJS', async () => {
    const ws = openStatements(asRole('projectManager'))
    const buffer = await buildStatementsWorkbook(ws, ws.rows, ws.deductions, 'همه پیمانکاران')
    expect(buffer.byteLength).toBeGreaterThan(1000)

    const book = new ExcelJS.Workbook()
    await book.xlsx.load(buffer)
    expect(book.worksheets.map((s) => s.name)).toEqual([...STATEMENT_SHEET_NAMES])

    const summary = book.getWorksheet(STATEMENT_SHEET_NAMES[0])!
    expect(summary.getRow(1).getCell(1).value).toBe('شاخص مالی')
    expect(summary.rowCount).toBeGreaterThanOrEqual(10)

    const lines = book.getWorksheet(STATEMENT_SHEET_NAMES[1])!
    expect(lines.getRow(1).getCell(1).value).toBe('کد WBS')
    expect(lines.rowCount).toBe(ws.rows.length + 1)
  })

  it('enforces strict RBAC separation of duties across Technical Office, PM, and read-only roles', async () => {
    const ws = openStatements(asRole('technicalOffice'))
    const row = ws.rows[0]!

    // Project Control and System Admin can read (via setupVersion 7 migration) but cannot mutate
    const pcWs = openStatements(asRole('projectControlManager'))
    expect(pcWs.permissions).toEqual({
      canEditAsBuilt: false,
      canFinalize: false,
      canEditDeduction: false,
    })
    const adminWs = openStatements(asRole('systemAdmin'))
    expect(adminWs.permissions.canEditAsBuilt).toBe(false)
    expect(adminWs.permissions.canFinalize).toBe(false)

    // Site Supervisor cannot read statements
    expect(() => openStatements(asRole('siteSupervisor'))).toThrow()

    // Technical Office cannot finalize
    await expect(
      finalizeStatements(asRole('technicalOffice'), {
        items: [{ statementId: row.statement.id, revision: 0, decision: { source: 'actual' } }],
      }),
    ).rejects.toThrow('فقط مدیر پروژه')

    // Project Manager cannot record As-Built
    await expect(
      recordAsBuilt(asRole('projectManager'), {
        statementId: row.statement.id,
        revision: 0,
        volumeValue: 22,
        measuredDate: '1405/1/26',
        sheetNumber: 'AB-PM',
      }),
    ).rejects.toThrow('فقط دفتر فنی')

    // Direct generic save to statementDeductions is blocked
    await expect(
      (save as (d: string, v: unknown) => Promise<unknown>)('statementDeductions', []),
    ).rejects.toThrow()
  })

  it('preserves backup/restore compatibility for v7 and legacy snapshots and migrates setupVersion 6 -> 7', async () => {
    const admin = asRole('systemAdmin')
    const snap = await createSnapshot(admin, ['statements', 'users'])
    expect(snap.setupVersion).toBe(7)
    expect(snap.data.statementDeductions).toEqual([])

    // Simulate legacy v6 snapshot (missing statementDeductions and missing statements.read on PC/Admin)
    const legacySnap = structuredClone(snap)
    legacySnap.setupVersion = 6
    delete legacySnap.data.statementDeductions
    for (const r of legacySnap.data.roles ?? []) {
      if (r.id === 'projectControlManager' || r.id === 'systemAdmin') {
        r.permissionIds = r.permissionIds.filter((p) => p !== 'statements.read')
      }
    }

    await restoreSnapshot(admin, legacySnap, ['statements', 'users'])
    const db = inspect()
    expect(db.statementDeductions).toEqual([])
    expect(
      db.roles.find((r) => r.id === 'projectControlManager')?.permissionIds.includes('statements.read'),
    ).toBe(true)
    expect(db.roles.find((r) => r.id === 'systemAdmin')?.permissionIds.includes('statements.read')).toBe(
      true,
    )

    // Verify cold reload migration from setupVersion 6 localStorage
    const store = storageMock()
    const v6Db = inspect()
    v6Db.setupVersion = 6
    for (const r of v6Db.roles) {
      if (r.id === 'projectControlManager' || r.id === 'systemAdmin') {
        r.permissionIds = r.permissionIds.filter((p) => p !== 'statements.read')
      }
    }
    store.setItem('mehregan.demo.v1', JSON.stringify(v6Db))
    vi.stubGlobal('localStorage', store)
    vi.resetModules()
    const reloaded = await import('../src/services/mockDb')
    expect(reloaded.inspect().setupVersion).toBe(7)
    expect(
      reloaded
        .inspect()
        .roles.find((r) => r.id === 'projectControlManager')
        ?.permissionIds.includes('statements.read'),
    ).toBe(true)
    vi.unstubAllGlobals()
  })
})
