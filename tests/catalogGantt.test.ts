import { afterEach, describe, expect, it, vi } from 'vitest'
import { location } from '../src/engines/catalogLbs'
import { newLine } from '../src/engines/catalogWizard'
import { datedSchedule, reviseGantt } from '../src/engines/gantt'
import { activityList, visibleRows } from '../src/engines/ganttLayout'
import { mockCatalog } from '../src/services/adapters/mock/catalog'
import { apiCatalog } from '../src/services/adapters/api/catalog'
import { resetDemoData } from '../src/services/mockDb'
import { openGantt } from '../src/services/schedule'
import type { Actor } from '../src/types/rbac'

const actor: Actor = { projectId: 'site/1', userId: 'projectControlManager', role: 'projectControlManager' }

async function publish() {
  const { id, setupRevision } = await mockCatalog.create(actor, {
    name: 'نمونه', id: actor.projectId, startDate: '2026-03-21',
  })
  const site = location('site', 'کارگاه')
  const draft = await mockCatalog.save(id, setupRevision, {
    selections: [{ wbsCode: '02.01' }, { wbsCode: '05.05.08' }],
    lbsNodes: [site], lbsRelations: [], archetypes: [],
    execution: { maxCrews: 1, crewContinuity: false },
    boq: [
      { ...newLine('02.01', site.id), manualDurationDays: 3 },
      newLine('05.05.08', site.id),
      { ...newLine('02.01', site.id, 2), manualDurationDays: 2 },
    ],
  })
  return mockCatalog.publish(id, draft.setupRevision)
}

afterEach(() => {
  vi.unstubAllGlobals()
  resetDemoData()
})

describe('catalog Gantt', () => {
  it('places a zero-day milestone at the exclusive finish and finds it by Persian code', async () => {
    await publish()
    const { project, plan, wbs } = openGantt(actor)
    const [manual, milestone] = plan.tasks
    const network = {
      tasks: [manual!, milestone!],
      dependencies: [{
        predecessorTaskId: manual!.id, successorTaskId: milestone!.id, lagDays: 0,
        type: 'FS' as const, source: 'wbs' as const,
      }],
    }
    const result = datedSchedule(project, network)
    expect(result.schedule[0]?.durationDays).toBe(3)
    expect(result.schedule[1]).toMatchObject({
      es: 3, ef: 3, durationDays: 0, startDate: '1405/1/4', finishDate: '1405/1/4',
    })
    expect(result.durationDays).toBe(3)
    expect(result.finish).toBe('1405/1/4')
    const list = activityList(project, result, wbs, new Set())
    const filters = { floor: '', specialty: '', query: '۰۵.۰۵.۰۸', critical: false }
    expect(visibleRows(project, list, filters, new Set())).toEqual([list[1]])
    expect(() => reviseGantt(project, network, {
      kind: 'update', id: milestone!.id, input: { crews: 1, durationOverride: 2 },
    })).toThrow(/نقطه عطف/)
  })

  it('updates just the selected task gate, persists the actor and rejects a stale second write', async () => {
    const { setupRevision } = await publish()
    const { gates } = await mockCatalog.setup(actor.projectId)
    const [first, second] = gates.filter(g => g.gateCode === 'G01')
    const input = { status: 'approved' as const, note: 'تأیید نهایی نقشه' }
    const saved = await mockCatalog.updateGate(actor, first!.taskId, 'G01', setupRevision, input)
    expect(saved).toMatchObject({ ...input, checkedBy: actor.userId, setupRevision: setupRevision + 1 })
    expect(Date.parse(saved.checkedAt!)).toBeGreaterThan(0)
    await expect(mockCatalog.updateGate(actor, second!.taskId, 'G01', setupRevision, input))
      .rejects.toMatchObject({ code: 'STALE_SETUP' })
    const fresh = await mockCatalog.setup(actor.projectId)
    expect(fresh.gates.find(g => g.taskId === first!.taskId)).toMatchObject(input)
    expect(fresh.gates.find(g => g.taskId === second!.taskId)).toEqual(second)
  })

  it('sends an encoded gate PATCH with only editable fields and the setup revision', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(Response.json({ setupRevision: 7 }))
    vi.stubGlobal('fetch', fetch)
    const input = { status: 'waived' as const, note: 'موقت', checkedBy: 'client', checkedAt: 'ignored' }
    await apiCatalog.updateGate(actor, 'task/4', 'G05', 6, input, 'unique-key')
    const [url, options] = fetch.mock.calls[0]!
    expect(url).toMatch(/\/projects\/site%2F1\/tasks\/task%2F4\/gates\/G05$/)
    expect(options?.method).toBe('PATCH')
    const headers = new Headers(options?.headers)
    expect(headers.get('If-Match')).toBe('"6"')
    expect(headers.get('Idempotency-Key')).toBe('unique-key')
    expect(JSON.parse(String(options?.body))).toEqual({ status: 'waived', note: 'موقت' })
  })
})
