import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Actor } from '../src/types/rbac'
import type { DailyReport } from '../src/types/dailyReport'

const actor: Actor = { projectId: 'site/1', role: 'projectManager', userId: 'u' }
const unauthorized = () =>
  Response.json({ code: 'UNAUTHORIZED', message: 'نشست نامعتبر است.' }, { status: 401 })

function useApi() {
  vi.stubEnv('VITE_DATA_SOURCE', 'api')
  vi.stubEnv('VITE_API_BASE_URL', '/v1')
  vi.stubEnv('VITE_ENABLE_DEMO_SWITCHER', 'true')
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('data source boundary', () => {
  it('uses the existing mock without HTTP by default', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { openWarehouse } = await import('../src/services/adapters')
    expect(
      (await openWarehouse({ ...actor, userId: 'projectManager', projectId: 'mehrgan-2' })).items.length,
    ).toBeGreaterThan(0)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects API mode with no base URL before opening any demo data', async () => {
    useApi()
    vi.stubEnv('VITE_API_BASE_URL', '')
    await expect(import('../src/services/adapters')).rejects.toThrow('VITE_API_BASE_URL')
  })

  it('ignores stored demo users, role switching and local data on HTTP and network failures', async () => {
    const fetch = useApi()
    const getItem = vi.fn(() => JSON.stringify(actor))
    vi.stubGlobal('localStorage', { getItem })
    const api = await import('../src/services/adapters')
    expect((await import('../src/demoSwitcher')).demoSwitcherEnabled).toBe(false)
    fetch.mockResolvedValueOnce(unauthorized()).mockRejectedValueOnce(new TypeError())
    await expect(api.login('pm', 'Mehregan@1405')).rejects.toMatchObject({ status: 401 })
    await expect(api.openDashboard(actor)).rejects.toMatchObject({ code: 'OFFLINE' })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(getItem).not.toHaveBeenCalled()
    const db = await import('../src/services/mockDb')
    expect(() => db.inspect()).toThrow()
    await expect(db.resetDemoData()).rejects.toThrow()
    await expect(db.reviewTransaction(() => null)).rejects.toThrow()
    const { readPersistedSession } = await import('../src/services/auth')
    expect(() => readPersistedSession()).toThrow()
    expect(getItem).not.toHaveBeenCalled()
  })

  it('sends a single revision-bound command per atomic workflow with encoded IDs', async () => {
    const fetch = useApi().mockImplementation(async () => Response.json([]))
    const api = await import('../src/services/adapters')
    await api.receivePurchase(actor, 'pr#1', '', 3)
    await api.reviewReport(actor, { reportId: 'r', revision: 0, action: 'approve' })
    await api.finalizeStatements(
      actor,
      { items: [{ statementId: 's', revision: 4, decision: { source: 'manual', value: 1.75 } }] },
      8,
    )
    await api.upsertStatementDeduction(actor, { varianceDecisionId: 'v', amountRial: 50 }, 9)
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/v1/projects/site%2F1/purchases/pr%231/receipt',
      '/v1/projects/site%2F1/reports/r/review',
      '/v1/projects/site%2F1/statements/finalize',
      '/v1/projects/site%2F1/statements/deductions/v',
    ])
    const headers = fetch.mock.calls.map(([, init]) => new Headers(init?.headers))
    expect(headers.map((h) => h.get('If-Match'))).toEqual(['"3"', '"0"', '"8"', '"9"'])
    expect(new Set(headers.map((h) => h.get('Idempotency-Key'))).size).toBe(4)
    expect(JSON.parse(String(fetch.mock.calls[2]![1]?.body))).toEqual({
      items: [{ statementId: 's', revision: 4, decision: { source: 'manual', value: '1.75' } }],
    })
    await expect(api.receivePurchase(actor, 'stale')).rejects.toThrow('نسخه')
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('omits client signatures, reviewer state and server-owned fields on writes', async () => {
    const fetch = useApi().mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json('p'))
    const api = await import('../src/services/adapters')
    const report: DailyReport = {
      id: 'r',
      revision: 2,
      date: '1405/1/26',
      projectId: 'bad',
      projectName: 'x',
      dayOfWeek: 'x',
      supervisorId: 'author',
      review: { status: 'returned', approvals: [], remarks: 'بررسی' },
      returns: [],
      engineerIds: [],
      attendance: [],
      workerActivities: [],
      taskLogs: [],
      visits: [],
      meetings: [],
      issues: { none: true },
      media: [],
      warehouseTransactionIds: ['foreign'],
    }
    await api.submitReport(actor, report)
    const body = JSON.parse(String(fetch.mock.calls[0]![1]?.body))
    expect(body.date).toBe('2026-04-15')
    for (const key of ['review', 'projectId', 'supervisorId', 'returns', 'warehouseTransactionIds'])
      expect(body).not.toHaveProperty(key)
    await api.publishProject(
      actor,
      {
        id: 'p',
        code: 'a',
        name: 'p',
        startDate: '1405/1/26',
        scheduleRevision: 5,
        startISO: '2026-04-15',
        execution: { crewContinuity: true, maxCrews: 1, specialties: [] },
        unitTypes: [],
        floorGroups: [],
        boq: [],
      },
      false,
      'setup-v2',
    )
    const project = JSON.parse(String(fetch.mock.calls[1]![1]?.body))
    expect(project.startDate).toBe('2026-04-15')
    expect(project).not.toHaveProperty('scheduleRevision')
    expect(project).not.toHaveProperty('startISO')
  })

  it('never sends or caches hash fields and rejects backups containing them', async () => {
    const fetch = useApi().mockResolvedValueOnce(Response.json([{ id: 'demo', passwordHash: 'secret' }]))
    const { readDomain } = await import('../src/services/adapters/api/transport')
    await expect(readDomain('users', new AbortController().signal)).rejects.toThrow('محرمانه')
    const api = await import('../src/services/adapters')
    await expect(
      api.importSnapshot(actor, '{"data":{"users":[{"passwordSalt":"secret"}]}}'),
    ).rejects.toThrow()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps XLSX content binary and assembles the one-time handoff locally', async () => {
    const fetch = useApi()
      .mockResolvedValueOnce(new Response('xlsx'))
      .mockResolvedValueOnce(
        Response.json({ userId: 'new', username: 'new', fullName: 'نام', mustChangePassword: true }),
      )
    const api = await import('../src/services/adapters')
    expect(new TextDecoder().decode(await api.exportWbs({ wbs: [], links: [] }))).toBe('xlsx')
    const handoff = await api.resetUserPassword(actor, 'new', 'initial-value')
    expect(handoff.password).toBe('initial-value')
    expect(fetch.mock.calls[1]?.[0]).toBe('/v1/users/new/password')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

async function application() {
  const { createMemoryHistory } = await import('vue-router')
  const { createMehreganApp } = await import('../src/app')
  const { useAuth } = await import('../src/stores/auth')
  const { router, cache, pinia } = createMehreganApp(createMemoryHistory())
  return { router, cache, auth: useAuth(pinia) }
}

function sessionServer(cookie: boolean, forced = false) {
  const user = { id: actor.userId, roleIds: [actor.role], fullName: 'مهرگان', mustChangePassword: forced }
  const role = { id: actor.role, landing: 'dashboard', name: 'مدیر', permissionIds: ['dashboard.read'] }
  const endpoints: Record<string, unknown> = {
    '/auth/me': { ...actor, user },
    '/users': [user],
    '/roles': [role],
    '/projects': [{ id: actor.projectId, name: 'پروژه' }],
    '/members': [{ ...actor, roleIds: [actor.role] }],
    '/modules/disabled': [],
  }
  return useApi().mockImplementation(async (url, init) => {
    const path = String(url).slice(3)
    if (path === '/auth/login') cookie = true
    if (path === '/auth/logout') {
      cookie = false
      return new Response(null, { status: 204 })
    }
    if (path === '/auth/refresh' || path === '/auth/login')
      return cookie ? Response.json({ accessToken: 'short' }) : unauthorized()
    if (new Headers(init?.headers).get('Authorization') !== 'Bearer short') return unauthorized()
    if (path === '/auth/change-password') {
      user.mustChangePassword = false
      return Response.json(user)
    }
    if (!Object.hasOwn(endpoints, path)) throw new Error('Unexpected request ' + path)
    return Response.json(endpoints[path])
  })
}

describe('API session and router', () => {
  it('restores a cookie session and redirects to login on one failed refresh', async () => {
    const fetch = sessionServer(true)
    const { router, auth, cache } = await application()
    await router.push('/dashboard')
    expect(router.currentRoute.value.name).toBe('dashboard')
    expect(auth.actor).toEqual(actor)
    auth.switchRole('systemAdmin')
    expect(auth.actor).toEqual(actor)
    const api = await import('../src/services/adapters')
    fetch.mockReset().mockImplementation(async () => unauthorized())
    await expect(api.openDashboard(actor)).rejects.toMatchObject({ status: 401 })
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
    expect(auth.authenticated).toBe(false)
    expect(cache.getQueryData(['mehregan', 'users'])).toBeUndefined()
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/v1/projects/site%2F1/dashboard',
      '/v1/auth/refresh',
    ])
  })

  it('defers protected bootstrap through forced password change and supports subsequent login', async () => {
    const fetch = sessionServer(false, true)
    const { router, auth } = await application()
    await router.push('/dashboard')
    expect(router.currentRoute.value.name).toBe('login')
    await auth.login('user', 'password')
    expect(auth.mustChangePassword).toBe(true)
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/v1/auth/refresh',
      '/v1/auth/login',
      '/v1/auth/me',
    ])
    await auth.changePassword('password', 'another-password')
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('dashboard')
    await auth.logout()
    await router.push('/login')
    expect(auth.authenticated).toBe(false)
    await auth.login('user', 'another-password')
    expect(auth.actor).toEqual(actor)
  })
})
