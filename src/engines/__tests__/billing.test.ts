import { describe, expect, it } from 'vitest'
import type { ReportApprovals, ReportReview } from '../../types/dailyReport'
import type { Approval, RoleKey } from '../../types/rbac'
import { compareStatementLine, generateVirtualStatements, reconcileStatement } from '../billing'

function sign<R extends RoleKey>(role: R, hour: number): Approval<R> {
  return { role, userId: role, signatureUrl: '/sign/' + role, signedAt: '2026-01-01T' + hour + ':00:00Z' }
}

const approvals: ReportApprovals = [
  sign('siteSupervisor', 10), sign('executiveManager', 11), sign('projectControlManager', 12),
]
const pm = sign('projectManager', 14)
const volume = (value: number, unit = 'm²') => ({ value, unit })
const log = { id: 'l', taskId: 't', contractorId: 'c', status: 'completed' as const, quantity: volume(10) }
const report = {
  id: 'r', projectId: 'p', review: { status: 'approved' as const, approvals }, taskLogs: [log],
}
const rate = { projectId: 'p', taskId: 't', contractorId: 'c', unit: 'm²', unitPriceRial: 125 }
const asBuilt = {
  volume: volume(12), approval: sign('technicalOffice', 13), asBuiltDrawingUrl: '/drawing',
}
const line = generateVirtualStatements(report, [rate])[0]!
const entry = { line, asBuilt, decision: { source: 'actual' as const } }

describe('virtual statements', () => {
  it('only bills completed logs and preserves the report, contractor and ordered signatures', () => {
    const lines = generateVirtualStatements({ ...report, taskLogs: [
      { ...log, id: 'a', status: 'started' }, log, { ...log, id: 'b', status: 'inProgress' },
    ] }, [rate])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      status: 'virtual', contractorId: 'c', taskId: 't', projectId: 'p',
      virtual: { approvals, reportId: 'r', taskLogId: 'l', amountRial: 1250,
        issuedAt: approvals[2].signedAt, volume: volume(10) },
    })
    expect(lines[0]!.id).toBe(line.id)
  })

  it('returns no lines at any intermediate stage', () => {
    const reviews: ReportReview[] = [
      { status: 'draft', approvals: [] }, { status: 'submitted', approvals: [approvals[0]] },
      { status: 'fieldApproved', approvals: [approvals[0], approvals[1]] },
    ]
    for (const review of reviews) expect(generateVirtualStatements({ ...report, review })).toEqual([])
  })

  it('fails closed on malformed approved records at runtime', () => {
    for (const invalid of [
      approvals.slice(0, 2), [...approvals].reverse(), [...approvals, approvals[2]],
      [approvals[0], approvals[1], sign('projectControlManager', 10)],
      [approvals[0], { ...approvals[1], signatureUrl: '' }, approvals[2]],
      [approvals[0], approvals[1], { ...approvals[2], signedAt: 'bad-date' }],
    ]) {
      const review = { status: 'approved' as const, approvals: invalid as unknown as ReportApprovals }
      expect(generateVirtualStatements({ ...report, review })).toEqual([])
    }
  })

  it('distinguishes a missing rate from zero and scopes rates by task, contractor and project', () => {
    const unrelated = [{ ...rate, taskId: 'x' }, { ...rate, contractorId: 'x' }, { ...rate, projectId: 'x' }]
    expect(generateVirtualStatements(report, unrelated)[0]!.virtual.amountRial).toBeNull()
    expect(generateVirtualStatements(report, [{ ...rate, unitPriceRial: 0 }])[0]!.virtual.amountRial).toBe(0)
  })

  it('rounds half a Rial up per line with decimal arithmetic', () => {
    const fractional = { ...report, taskLogs: [{ ...log, quantity: volume(1.005) }] }
    expect(generateVirtualStatements(fractional, [{ ...rate, unitPriceRial: 100 }])[0]!.virtual.amountRial).toBe(101)
  })

  it('rejects invalid quantities, rates, unsafe totals and duplicate sources', () => {
    expect(() => generateVirtualStatements({ ...report, taskLogs: [log, log] })).toThrow(/Duplicate/)
    expect(() => generateVirtualStatements(report, [rate, rate])).toThrow(/Ambiguous/)
    expect(() => generateVirtualStatements(report, [{ ...rate, unit: 'kg' }])).toThrow(/unit/)
    expect(() => generateVirtualStatements({ ...report, taskLogs: [{ ...log, quantity: volume(-1) }] })).toThrow()
    for (const invalid of [-1, NaN, 1.5, Number.MAX_SAFE_INTEGER]) {
      expect(() => generateVirtualStatements(report, [{ ...rate, unitPriceRial: invalid }])).toThrow(RangeError)
    }
  })
})

describe('technical office and PM reconciliation', () => {
  it('compares signed actual minus virtual before any PM decision', () => {
    expect(compareStatementLine(line, asBuilt)).toMatchObject({
      actual: { amountRial: 1500 }, variance: { volume: volume(2), percent: 20, amountRial: 250 },
    })
    expect(compareStatementLine(line, { ...asBuilt, volume: volume(8) }).variance.percent).toBe(-20)
  })

  it('avoids division by zero for a zero-volume unpriced line', () => {
    const zero = generateVirtualStatements({ ...report, taskLogs: [{ ...log, quantity: volume(0) }] })[0]!
    expect(compareStatementLine(zero, asBuilt).variance).toEqual({ volume: volume(12), percent: null, amountRial: null })
  })

  it('applies each source separately, retains evidence and totals only selected values', () => {
    const lines = generateVirtualStatements({
      ...report, taskLogs: [log, { ...log, id: 'l2' }, { ...log, id: 'l3' }],
    }, [rate])
    const result = reconcileStatement([
      { line: lines[0]!, asBuilt, decision: { source: 'virtual' } },
      { line: lines[1]!, asBuilt, decision: { source: 'actual' } },
      { line: lines[2]!, asBuilt, decision: { source: 'manual', volume: volume(11) } },
    ], pm)
    expect(result.volumes).toEqual([volume(33)])
    expect(result.totalRial).toBe(4125)
    expect(result.lines.map(l => l.selected.amountRial)).toEqual([1250, 1500, 1375])
    expect(result.lines[2]).toMatchObject({
      status: 'finalApproved', virtual: lines[2]!.virtual, actual: asBuilt,
      final: { approval: pm, source: 'manual', adjustment: { amountRial: 1375 } },
    })
    expect(lines[2]!.status).toBe('virtual')
  })

  it('separates different units and never presents the priced subtotal as a complete amount', () => {
    const extra = generateVirtualStatements({
      ...report, taskLogs: [{ ...log, id: 'l2', taskId: 'other', quantity: volume(2, 'kg') }],
    })[0]!
    const unpriced = { ...entry, line: extra, asBuilt: { ...asBuilt, volume: volume(3, 'kg') } }
    expect(reconcileStatement([unpriced], pm)).toMatchObject({ totalRial: null, unpricedCount: 1 })
    expect(reconcileStatement([entry, unpriced], pm)).toMatchObject({
      volumes: [volume(12), volume(3, 'kg')], pricedSubtotalRial: 1500, totalRial: null, unpricedCount: 1,
    })
  })

  it('rejects incompatible measurement units and missing evidence', () => {
    expect(() => compareStatementLine(line, { ...asBuilt, volume: volume(1, 'kg') })).toThrow(/unit/)
    expect(() => compareStatementLine(line, { ...asBuilt, asBuiltDrawingUrl: '' })).toThrow(/As-Built/)
    expect(() => reconcileStatement([{ ...entry, decision: { source: 'manual', volume: volume(1, 'kg') } }], pm)).toThrow(/unit/)
    expect(() => reconcileStatement([entry], { ...pm, signatureUrl: '' })).toThrow(/signature/)
    expect(() => reconcileStatement([entry], sign('projectManager', 12))).toThrow(/Premature/)
  })

  it('rejects empty or repeated lines and mixing contractors or projects', () => {
    expect(() => reconcileStatement([], pm)).toThrow(/No statement/)
    expect(() => reconcileStatement([entry, entry], pm)).toThrow(/Duplicate/)
    for (const change of [{ contractorId: 'x' }, { projectId: 'x' }]) {
      const other = { ...entry, line: { ...line, id: 'other', ...change } }
      expect(() => reconcileStatement([entry, other], pm)).toThrow(/mixed/)
    }
  })
})
