import { Decimal } from 'decimal.js'
import type { CatalogTreeNode, CatalogWorkspace, CatalogPreview, CatalogLine } from '../../../types/catalog'
import type { ProjectTask } from '../../../types/project'
import { candidateRate, newSelection } from '../../../engines/catalogWizard'
import { expandNodes } from '../../../engines/catalogLbs'
import { datedSchedule } from '../../../engines/gantt'
import { uuid } from '../../../utils/crypto'
import { sha256 } from '../../../utils/sha256'
import { toRaw } from 'vue'
import { cloneData } from '../../../utils/browser'
import { searchKey, latinDigits } from '../../../utils/persian'
import { writeWorkbook, readWorkbook } from '../../../utils/excel'
import { ApiError } from '../../apiClient'
import { inspect, transaction, type Database } from '../../mockDb'
import { replaceSchedule } from '../../schedule'
import type { apiCatalog } from '../api/catalog'
import { fromWire, toWire } from '../api/wire'
import sample from './catalogSample.json'

const releaseId = 'sample'
const nodes = sample.rows.map((n, sortOrder) => ({
  ...n, releaseId, sortOrder, id: n.code, approvalNote: 'نسخه نمونه', children: [],
  candidateCount: sample.candidates.filter(c => c.wbsCode === n.code).length,
})) as CatalogTreeNode[]
const gates = sample.gates.map(g => ({ ...g, releaseId, id: g.code }))
const levels = sample.levels.map(l => ({ ...l, releaseId }))
const count = nodes.filter(n => n.schedulable).length
const release = {
  id: releaseId, version: 'v1.0', status: 'published' as const, publishedAt: '2026-12-28T00:00:00Z',
  wbsSourceFile: '', rbsSourceFile: '', wbsChecksum: '', rbsChecksum: '',
  counts: { nodes: nodes.length, schedulable: count, relations: 0, gates: gates.length,
    gateLinks: nodes.reduce((s,n)=>s+n.gateCodes.length,0), lbsLevels: levels.length, norms: count,
    evidences: 0, candidates: sample.candidates.length },
}
function workspace(db: Database, id: string, revision?: number) {
  const d = db.catalog?.[id]
  if (!d) throw new Error('پروژه کاتالوگی یافت نشد.')
  if (revision !== undefined && d.setupRevision !== revision)
    throw new ApiError(409, { code: 'STALE_SETUP', message: 'نسخه تنظیمات پروژه تغییر کرده است.' })
  return d
}
function plan(db: Database, d: CatalogWorkspace) {
  const project = db.projects.find(p => p.id === d.projectId)!
  const lines = d.boq.filter(l => l.overrideMode !== 'exclude')
  const specMap = new Map((d.execution.specialties ?? []).map(s => [s.specialty, s]))
  const tasks = lines.map((l): ProjectTask => {
    const s = d.selections.find(s => s.wbsCode === l.wbsCode)!
    const days = l.manualDurationDays ?? s.defaultManualDays
    const spec = s.durationMode === 'milestone' ? undefined : specMap.get(s.specialty)
    const maxCrews = spec ? Math.min(d.execution.maxCrews ?? spec.maxCrews, spec.maxCrews) : (d.execution.maxCrews ?? 6)
    const crews = Math.min(maxCrews, spec ? spec.crews : l.crews)
    return {
      id: JSON.stringify([d.projectId,l.wbsCode,l.lbsNodeId,l.lotIndex]), projectId: d.projectId,
      source: 'wbs', catalogWbsCode: l.wbsCode, lbsNodeId: l.lbsNodeId, name: s.titleOverride ?? s.title,
      spaceName: d.lbsNodes.find(n => n.id === l.lbsNodeId)!.name,
      location: { floorId: l.lbsNodeId, spaceId: l.lbsNodeId, unitId: l.lbsNodeId },
      volume: { value: Number(l.quantity ?? 1), unit: s.unit }, dailyRate: s.dailyRate ? Number(s.dailyRate) : null,
      durationMode: s.durationMode, ...(days && { manualDurationDays: days }), isMilestone: s.durationMode === 'milestone',
      crews, maxCrews: Math.max(crews, maxCrews), spaceReady: false, progressPercent: 0, requiredMaterials: [],
    }
  })
  const schedule = datedSchedule(project, { tasks, dependencies: [] })
  const gateCounts: Record<string, number> = {}
  const previewTasks = tasks.map((t, i) => {
    const gateCodes = nodes.find(n=>n.code===t.catalogWbsCode)!.gateCodes
    gateCodes.forEach(c => gateCounts[c]=(gateCounts[c]??0)+1)
    return { ...t, ...schedule.schedule[i], lotIndex: lines[i]!.lotIndex, gateCodes }
  })
  const preview: CatalogPreview = {
    setupRevision:d.setupRevision, selectionHash:d.selectionHash, gateCounts, dependencies:[], unresolvedRelations:[],
    tasks:toWire(previewTasks) as CatalogPreview['tasks'],
    summary:{totalDays:schedule.durationDays,criticalCount:schedule.critical,milestones:tasks.filter(t=>t.isMilestone).length,
      resolvedRelations:0,gateCount:Object.values(gateCounts).reduce((a,b)=>a+b,0)},
  }
  return { preview, schedule }
}

function sheets(d: CatalogWorkspace) {
  return ['متره_نرخ_محور','مدت_دستی'].map((name,i)=>{
    const codes = d.selections.filter(s=>s.durationMode===(i?'manual_duration':'rate_based')).map(s=>s.wbsCode)
    const lines = d.boq.filter(l=>codes.includes(l.wbsCode))
    const rows = lines.map(l=>[l.wbsCode,l.lbsNodeId,l.lotIndex,l.quantity??l.manualDurationDays??''])
    return {name,headers:['فعالیت','مکان','بخش',i?'مدت':'مقدار'],rows,lines,workbookMeta:{projectId:d.projectId,selectionHash:d.selectionHash}}
  })
}
export const mockCatalog: typeof apiCatalog = {
  releases: async () => [release],
  levels: async () => levels,
  gates: async () => gates,
  async tree(_version, filters = {}) {
    function branch(parent:string|null): CatalogTreeNode[] {
      return nodes.filter(n=>n.parentCode===parent).flatMap(n=>{
        const children = branch(n.code)
        const match = (!filters.branch || n.code.startsWith(filters.branch)) && searchKey(n.code+n.title).includes(searchKey(filters.q??''))
        if(filters.schedulableOnly && !n.schedulable) return children
        return children.length || match ? [{...n,children}] : []
      })
    }
    return branch(null)
  },
  async node(_version,code) {
    const n=nodes.find(n=>n.code===code)!
    const norm=n.unit && n.durationMode ? {...n,wbsCode:code,unit:n.unit,durationMode:n.durationMode,confidenceGrade:n.confidenceGrade!,researchStatus:'نمونه',approvalStatus:'نمونه',actionNote:''}:null
    return {node:n,norm,candidates:sample.candidates.filter(c=>c.wbsCode===code).map(c=>({...c,releaseId,id:c.evidenceCode})),
      incoming:[],outgoing:[],evidences:[],gates:gates.filter(g=>n.gateCodes.includes(g.code))}
  },
  async create(actor,input) {
    return transaction(db=>{
      const id=input.id??uuid(),code=input.code??id
      const d:CatalogWorkspace={projectId:id,code,name:input.name,startDate:input.startDate,
        location:input.location??'',description:input.description??'',setupMode:'catalog_v2',release,
        catalogReleaseVersion:release.version,setupRevision:1,execution:{crewContinuity:false,maxCrews:null},selectionHash:sha256(id),
        archetypes:[],selections:[],lbsNodes:[],lbsRelations:[],boq:[],gates:[],lbsLevels:levels}
      db.catalog??={}
      db.catalog[id]=d
      db.projects.push({id,code,name:d.name,startDate:fromWire<{startDate:import('../../../types/project').JalaliDate}>({startDate:d.startDate}).startDate,
        startISO:d.startDate,setupMode:d.setupMode,catalogReleaseId:releaseId,unitTypes:[],floorGroups:[],boq:[],execution:{crewContinuity:false,maxCrews:6,specialties:[]}})
      db.members.push({projectId:id,userId:actor.userId,roleIds:[actor.role]})
      return {...d,id}
    })
  },
  setup:async id=>workspace(inspect(),id),
  async save(id,revision,input) {
    return transaction(db=>{
      const d=workspace(db,id,revision)
      const {lbsNodes,archetypes,lbsRelations,execution,selections,boq}=cloneData(toRaw(input))
      const selected=selections.map(s=>{
        const item=newSelection(nodes.find(n=>n.code===s.wbsCode)!)
        const candidates=sample.candidates.filter(c=>c.wbsCode===s.wbsCode).map(c=>({...c,dailyRate:candidateRate(c.output8h)}))
        const candidate=candidates.find(c=>c.evidenceCode===s.selectedEvidenceCode)
        return {...item,...s,candidates,dailyRate:s.rateSource==='custom'?s.dailyRate??null:candidate?.dailyRate??item.dailyRate}
      })
      const expanded=expandNodes(lbsNodes,archetypes)
      const rows:CatalogLine[]=boq.filter(l=>l.overrideMode!=='inherit')
      for(const node of expanded) {
        const t=archetypes.find(a=>a.id===node.archetypeId)
        const amounts=node.generated?t?.spaces.find(s=>node.id===node.parentId+'/'+s.id)?.boq:t?.boq
        for(const amount of amounts??[]) {
          const key=JSON.stringify([node.id,amount.wbsCode,amount.lotIndex])
          const row=rows.find(l=>l.lbsNodeId===node.id&&l.wbsCode===amount.wbsCode&&l.lotIndex===amount.lotIndex)
          if(row)row.templateSourceKey=key
          else rows.push({...amount,lbsNodeId:node.id,templateSourceKey:key,overrideMode:'inherit'})
        }
      }
      Object.assign(d,{selections:selected,lbsNodes:expanded,lbsRelations,archetypes,execution,boq:rows})
      d.selectionHash=sha256(JSON.stringify([id,selected,expanded,lbsRelations,archetypes,rows.map(l=>[l.wbsCode,l.lbsNodeId,l.lotIndex,l.crews,l.overrideMode])]))
      d.setupRevision++
      return d
    })
  },
  async preview(id) {
    const db=inspect()
    return plan(db,workspace(db,id)).preview
  },
  async publish(id,revision) {
    return transaction(db=>{
      const d=workspace(db,id,revision)
      d.setupRevision++
      const {preview,schedule}=plan(db,d)
      replaceSchedule(db,id,schedule)
      d.gates=preview.tasks.flatMap(t=>t.gateCodes.map(gateCode=>d.gates.find(g=>g.taskId===t.id&&g.gateCode===gateCode)??{
        projectId:id,taskId:t.id,gateCode,status:'pending' as const,note:null,checkedBy:null,checkedAt:null}))
      return preview
    })
  },
  async updateGate(actor,taskId,gateCode,revision,input) {
    return transaction(db=>{
      const d=workspace(db,actor.projectId,revision)
      const gate=d.gates.find(g=>g.taskId===taskId&&g.gateCode===gateCode)!
      Object.assign(gate,input,{checkedAt:new Date().toISOString(),checkedBy:actor.userId})
      return {...gate,setupRevision:++d.setupRevision}
    })
  },
  async download(id) {
    return new Blob([await writeWorkbook(sheets(workspace(inspect(),id)))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
  },
  async upload(id,file) {
    const d=workspace(inspect(),id),tabs=sheets(d)
    const read=await readWorkbook(await file.arrayBuffer(),tabs.map(t=>t.name),{expected:tabs[0]!.workbookMeta,
      mismatch:new ApiError(409,{code:'STALE_BOQ_TEMPLATE',message:'الگوی متره قدیمی است.'})})
    const changes:CatalogPreviewChanges=[]
    tabs.forEach(({name,headers,lines,rows},i)=>read(name,headers,cells=>{
      const index=rows.findIndex(r=>r.slice(0,3).every((v,k)=>String(v)===cells[k]))
      const line=lines[index],value=latinDigits(cells[3]!)
      if(!line) throw new Error('ردیف نامعتبر')
      if(!value)return
      const previous=String(rows[index]![3])||null
      const delta=new Decimal(value).minus(previous??0)
      if(!delta.isZero()||previous===null) changes.push({...line,previous,delta:delta.toFixed(),overrideMode:'value',...(i?{manualDurationDays:Number(value)}:{quantity:value})})
    }))
    return {changes,setupRevision:d.setupRevision,selectionHash:d.selectionHash}
  },
}
type CatalogPreviewChanges = import('../../../types/catalog').CatalogBoqPreview['changes']
