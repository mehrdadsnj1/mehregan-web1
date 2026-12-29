import { Decimal } from 'decimal.js'
import type {
  CandidateRate, CatalogAmount, CatalogBoqPreview, CatalogLine, CatalogSelection,
  CatalogTreeNode, CatalogWorkspace,
} from '../types/catalog'
import { fa, latinDigits } from '../utils/persian'

export function candidateRate(output: string) {
  const exact = new Decimal(output)
  const rounded = exact.toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
  return rounded.isZero() ? exact.toFixed() : rounded.toFixed(2)
}

export function newSelection(node: CatalogTreeNode): CatalogSelection {
  if (!node.schedulable || !node.durationMode || !node.unit)
    throw new Error('این ردیف قابل برنامه‌ریزی نیست.')
  return {
    wbsCode: node.code, title: node.title, titleOverride: null, durationMode: node.durationMode,
    specialty: node.defaultSpecialty ?? node.title, confidenceGrade: node.confidenceGrade ?? '',
    unit: node.unit, rateSource: 'base', dailyRate: node.baseDailyRate, candidates: [],
    selectedEvidenceCode: null, defaultManualDays: null, crewSize: node.baseCrewSize?.toString() ?? null,
  }
}

const decimal = (v: string) => /^\d{1,12}(\.\d{1,6})?$/.test(v)
const integer = (v: number | null) => v !== null && Number.isInteger(v) && v > 0 && v <= 2147483647

export function switchRate(s: CatalogSelection, node: CatalogTreeNode, choice: CandidateRate | string | null) {
  if (s.durationMode !== 'rate_based' || s.wbsCode !== node.code)
    throw new Error('برای این فعالیت امکان تغییر نرخ وجود ندارد.')
  const base = newSelection(node)
  if (typeof choice === 'string') {
    const rate = latinDigits(choice.trim())
    if (!decimal(rate) || new Decimal(rate).lte(0))
      throw new Error('نرخ مثبت با حداکثر ۱۲ رقم صحیح و ۶ رقم اعشار وارد کنید.')
    Object.assign(s, { rateSource:'custom', dailyRate:rate, selectedEvidenceCode:null, confidenceGrade:base.confidenceGrade })
  } else {
    Object.assign(s, {
      rateSource: choice ? 'candidate':'base',
      selectedEvidenceCode: choice?.evidenceCode ?? null,
      dailyRate: choice?.dailyRate ?? base.dailyRate,
      crewSize: choice?.equivalentCrew?.toString() ?? base.crewSize,
      confidenceGrade: choice?.grade ?? base.confidenceGrade,
    })
  }
}

export function deselect(d: CatalogWorkspace, codes: Set<string>) {
  const keep = (l: {wbsCode:string}) => !codes.has(l.wbsCode)
  d.selections = d.selections.filter(keep)
  d.boq = d.boq.filter(keep)
  for(const t of d.archetypes)
    for(const group of [t,...t.spaces]) group.boq = group.boq.filter(keep)
}

export function newLine(wbsCode:string, lbsNodeId:string, lotIndex=1):CatalogLine {
  return { wbsCode, lbsNodeId, lotIndex, quantity:null, manualDurationDays:null, crews:1, overrideMode:'value',templateSourceKey:null }
}

export function placeActivities(d: CatalogWorkspace) {
  const placed = new Set<string>([
    ...d.boq.map((l) => l.wbsCode),
    ...d.archetypes.flatMap((t) => [...t.boq, ...t.spaces.flatMap((s) => s.boq)].map((l) => l.wbsCode)),
  ])
  const root = d.lbsNodes.find((n) => n.level === 1)
  if (!root) return
  // Auto-place milestones on site if not placed anywhere yet; rate/manual activities are placed in Step 3 tabs.
  for (const s of d.selections)
    if (s.durationMode === 'milestone' && !placed.has(s.wbsCode)) d.boq.push(newLine(s.wbsCode, root.id))
}

export function validateAmount(line: CatalogAmount, s: CatalogSelection, complete: boolean) {
  const {quantity, manualDurationDays, crews}=line
  const label = fa(s.wbsCode)+' · '+s.title+' — '
  if (!integer(crews)) throw new Error(label+'تعداد اکیپ باید عدد صحیح مثبت باشد.')
  if (s.durationMode==='rate_based') {
    if ((complete && quantity===null) || (quantity!==null && !decimal(quantity)))
      throw new Error(label+'متره نامنفی با حداکثر ۱۲ رقم صحیح و ۶ رقم اعشار وارد کنید.')
  } else if (quantity!==null || s.dailyRate!==null) throw new Error(label+'نرخ و متره مجاز نیست.')
  if (s.durationMode==='manual_duration') {
    if ((complete || manualDurationDays!==null) && !integer(manualDurationDays ?? s.defaultManualDays))
      throw new Error(label+'مدت دستی باید تعداد روز صحیح و مثبت باشد.')
  } else if(manualDurationDays!==null) throw new Error(label+'مدت دستی مجاز نیست.')
}

export const lineKey = (l:CatalogLine)=> JSON.stringify([l.wbsCode,l.lbsNodeId,l.lotIndex])

export function validateDraft(d: CatalogWorkspace, complete: boolean) {
  const selections = new Map(d.selections.map(s=>[s.wbsCode,s]))
  const keys = new Set<string>()
  const placed = new Set<string>([
    ...d.boq.filter((l) => l.overrideMode !== 'exclude').map((l) => l.wbsCode),
    ...d.archetypes.flatMap((t) => [...t.boq, ...t.spaces.flatMap((s) => s.boq)].map((l) => l.wbsCode)),
  ])
  if(complete) {
    if (d.selections.some(s=>!placed.has(s.wbsCode)))
      throw new Error('در مرحله متره، محل اجرای فعالیت‌های انتخاب‌شده را مشخص کنید.')
  }
  for(const t of d.archetypes) {
    for(const group of [t,...t.spaces]) {
      if(!group.name.trim()) throw new Error('نام تیپ و فضاها را کامل کنید.')
      for(const row of group.boq) validateAmount(row,selections.get(row.wbsCode)!,complete)
    }
  }
  for(const l of d.boq) {
    const key=lineKey(l)
    if(keys.has(key)) throw new Error('ردیف تکراری متره برای '+fa(l.wbsCode)+' در یک مکان و بخش اجرا.')
    keys.add(key)
    validateAmount(l,selections.get(l.wbsCode)!,complete && l.overrideMode!=='exclude')
  }
  for (const s of d.execution.specialties ?? []) {
    if (!integer(s.crews) || !integer(s.maxCrews) || s.crews > s.maxCrews)
      throw new Error('تعداد اکیپ تخصص «' + s.specialty + '» نباید بیشتر از سقف هر فعالیت باشد.')
  }
}

export function mergeChanges(lines: CatalogLine[], changes: CatalogBoqPreview['changes']) {
  const rows = new Map(lines.map((l) => [lineKey(l), l]))
  for (const {
    previous: _previous,
    delta: _delta,
    archetypeId: _archetypeId,
    spaceId: _spaceId,
    targetLabel: _targetLabel,
    ...line
  } of changes) {
    if (line.overrideMode === 'exclude' && !line.templateSourceKey) rows.delete(lineKey(line))
    else rows.set(lineKey(line), line)
  }
  return [...rows.values()]
}

export function applyExcelChanges(d: CatalogWorkspace, changes: CatalogBoqPreview['changes']) {
  const direct: CatalogBoqPreview['changes'] = []
  for (const change of changes) {
    if (change.archetypeId && change.spaceId) {
      const archetype = d.archetypes.find((t) => t.id === change.archetypeId)
      const space = archetype?.spaces.find((sp) => sp.id === change.spaceId)
      if (!archetype || !space) continue
      const idx = space.boq.findIndex(
        (row) => row.wbsCode === change.wbsCode && row.lotIndex === change.lotIndex,
      )
      if (change.overrideMode === 'exclude') {
        if (idx >= 0) space.boq.splice(idx, 1)
        const prefix = JSON.stringify([archetype.id, space.id, change.wbsCode, change.lotIndex])
        d.boq = d.boq.filter((l) => !(l.templateSourceKey === prefix && l.overrideMode === 'inherit'))
      } else {
        const entry: CatalogAmount = {
          wbsCode: change.wbsCode,
          lotIndex: change.lotIndex,
          quantity: change.quantity,
          manualDurationDays: change.manualDurationDays,
          crews: change.crews,
        }
        if (idx >= 0) space.boq[idx] = entry
        else space.boq.push(entry)
      }
    } else {
      direct.push(change)
    }
  }
  if (direct.length) d.boq = mergeChanges(d.boq, direct)
}
