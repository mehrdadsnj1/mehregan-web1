import { afterEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { mockCatalog } from '../src/services/adapters/mock/catalog'
import { apiCatalog } from '../src/services/adapters/api/catalog'
import { fromWire, toWire } from '../src/services/adapters/api/wire'
import { inspect, resetDemoData } from '../src/services/mockDb'
import { catalogUnits, units } from '../src/types/wbs'
import { faQuantity } from '../src/utils/persian'
import { location } from '../src/engines/catalogLbs'
import { newLine } from '../src/engines/catalogWizard'
import type { Actor } from '../src/types/rbac'
import type { ProjectTask } from '../src/types/project'

const actor: Actor = { projectId: 'mehrgan-2', role: 'projectControlManager', userId: 'projectControlManager' }
const deck = '04.05.03.06'
afterEach(() => vi.unstubAllGlobals())

describe('catalog adapters', () => {
  it('formats all 14 catalog units and preserves decimal strings at the NUMERIC limit', () => {
    expect(new Set(catalogUnits).size).toBe(14)
    for (const unit of catalogUnits) {
      expect(units).toContain(unit)
      expect(faQuantity('99.10', unit)).toBe('۹۹٫۱۰ ' + unit)
    }
    const source = { catalogWbsCode: deck, dailyRate: '999999999999.123456',
      volume: { value: '999999999999.000001', unit:'مترمربع' } }
    const task = fromWire<ProjectTask>(source)
    expect(task.volume.exactValue).toBe(source.volume.value)
    expect(task.exactDailyRate).toBe(source.dailyRate)
    expect(toWire(task)).toEqual(source)
  })

  it('encodes path segments, preserves candidate rates and quotes the setup revision on writes only', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({dailyRate:'99.10'}))
    vi.stubGlobal('fetch',fetch)
    await apiCatalog.tree('v/1',{branch:'04',schedulableOnly:false})
    await apiCatalog.node('v/1',deck)
    await apiCatalog.create(actor,{name:'پروژه',startDate:'2026-04-15'},'create')
    await apiCatalog.save('p',3,{
      selections:[{wbsCode:deck,rateSource:'custom',dailyRate:'999999999999.123456'}],
      execution:{crewContinuity:false,maxCrews:null},archetypes:[],lbsNodes:[],lbsRelations:[],boq:[],
    },'save')
    expect(await apiCatalog.preview('p')).toEqual({dailyRate:'99.10'})
    await apiCatalog.publish('p',4,'publish')
    await apiCatalog.updateGate({...actor,projectId:'p'},'t/1','G01',5,{status:'approved',note:'ثبت شد'},'gate')
    const requests=fetch.mock.calls
    expect(requests[0]![0]).toContain('/v%2F1/tree?branch=04&schedulableOnly=false')
    expect(requests[1]![0]).toContain('/v%2F1/nodes/'+deck)
    expect(requests[4]![0]).toContain('/catalog-setup/preview?dryRun=true')
    expect(requests[6]![0]).toContain('/tasks/t%2F1/gates/G01')
    expect(JSON.parse(String(requests[3]![1]?.body)).selections[0].dailyRate).toBe('999999999999.123456')
    expect(requests.map(([,init])=>init?.method)).toEqual(['GET','GET','POST','PUT','POST','POST','PATCH'])
    const headers=requests.map(([,init])=>new Headers(init?.headers))
    expect(headers.map(h=>h.get('if-match'))).toEqual([null,null,null,'"3"',null,'"4"','"5"'])
    expect(headers.map(h=>h.get('idempotency-key'))).toEqual([null,null,'create','save',null,'publish','gate'])
  })

  it('passes through binary workbooks and maps multipart conflicts to the Persian error envelope', async () => {
    const error={code:'STALE_BOQ_TEMPLATE',message:'الگوی متره قدیمی است.',fieldErrors:{file:'قدیمی'},details:{revision:7}}
    const fetch=vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response('xlsx'))
      .mockResolvedValueOnce(Response.json(error,{status:409}))
    vi.stubGlobal('fetch',fetch)
    const blob = await apiCatalog.download('p')
    expect(await blob.text()).toBe('xlsx')
    await expect(apiCatalog.upload('p',blob)).rejects.toMatchObject({...error,status:409})
    const [url,init]=fetch.mock.calls[1]!
    expect(url).toContain('/boq/preview?dryRun=true')
    expect([...(init?.body as FormData).keys()]).toEqual(['file'])
    expect(new Headers(init?.headers).has('Idempotency-Key')).toBe(false)
  })

  it('keeps mock projects empty until publication and persists checked gates across reads', async () => {
    await resetDemoData()
    const {id} = await mockCatalog.create(actor,{name:'عرشه',startDate:'2026-04-15'})
    const draft = reactive(await mockCatalog.setup(id))
    const site=location('site','سایت')
    const saved=await mockCatalog.save(id,1,reactive({
      ...draft, lbsNodes:[site], selections:[{wbsCode:deck,rateSource:'candidate',selectedEvidenceCode:'V15.18-18'},
        {wbsCode:'05.05.08'},{wbsCode:'02.01',defaultManualDays:4}],
      boq:[{...newLine(deck,site.id),quantity:'199'},newLine('05.05.08',site.id),newLine('02.01',site.id)],
    }))
    expect(saved.selections[0]?.dailyRate).toBe('99.10')
    const preview=await mockCatalog.preview(id)
    expect(preview.tasks.map(t=>t.durationDays)).toEqual([3,0,4])
    expect(inspect().tasks.filter(t=>t.projectId===id)).toHaveLength(0)
    await mockCatalog.publish(id,2)
    const check=(await mockCatalog.setup(id)).gates[0]!
    const change={status:'approved',note:'بررسی شد'} as const
    await mockCatalog.updateGate({...actor,projectId:id},check.taskId,check.gateCode,3,change)
    expect((await mockCatalog.setup(id)).gates[0]).toMatchObject({...change,checkedBy:actor.userId})
    await expect(mockCatalog.publish(id,3)).rejects.toMatchObject({code:'STALE_SETUP'})
  })
})
