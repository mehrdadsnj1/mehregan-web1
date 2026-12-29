import type { CatalogUnit } from './wbs'
import type { TaskDependency, TaskLocation } from './project'

export type DurationMode = 'rate_based' | 'manual_duration' | 'milestone'
export type RateSource = 'base' | 'candidate' | 'custom'
export type GateStatus = 'pending' | 'approved' | 'waived' | 'not_applicable'
export type LbsKind = 'site' | 'block' | 'floor' | 'section' | 'space' | 'zone' | 'riser' | 'facade' | 'common'
export type OverrideMode = 'inherit' | 'value' | 'exclude'

export interface Release {
  id: string
  version: string
  status: 'published'
  publishedAt: string
  wbsSourceFile: string
  rbsSourceFile: string
  wbsChecksum: string
  rbsChecksum: string
}
export interface CatalogRelease extends Release {
  counts: Record<'nodes' | 'schedulable' | 'relations' | 'gates' | 'gateLinks' | 'lbsLevels' | 'norms' | 'evidences' | 'candidates', number>
}
interface RecordId {
  id: string
  releaseId: string
}
export interface CatalogNode extends RecordId {
  code: string
  parentCode: string | null
  depth: number
  sortOrder: number
  title: string
  kind: 'شاخه' | 'بسته کاری' | 'بسته برنامه‌ریزی' | 'فعالیت'
  schedulable: boolean
  unit: CatalogUnit | null
  suggestedLbsPattern: string | null
  defaultSpecialty: string | null
  approvalNote: string
}
export interface CatalogTreeNode extends CatalogNode {
  children: CatalogTreeNode[]
  durationMode: DurationMode | null
  baseCrewSize: number | null
  baseDailyRate: string | null
  confidenceGrade: string | null
  candidateCount: number
  gateCodes: string[]
}
export interface CatalogNorm extends RecordId {
  wbsCode: string
  unit: CatalogUnit
  durationMode: DurationMode
  baseCrewSize: number | null
  baseDailyRate: string | null
  confidenceGrade: string
  researchStatus: string
  approvalStatus: string
  actionNote: string
}
export interface CatalogEvidence extends RecordId {
  wbsCode: string
  evidenceCode: string
  additionalWbsCodes: string[]
  methodTitle: string
  unit: string
  equivalentCrew: number | null
  manHoursPerUnit: string | null
  output8h: string | null
  sourceRef: string
  sourceUrl: string
  grade: string
  limitation: string
  isCandidate: boolean
  candidateStatus: string | null
}
export interface CatalogRelation extends RecordId {
  predecessorCode: string
  successorCode: string
  relType: 'FS' | 'SS'
  lagDays: number
  spatialScope: string
  activationCondition: string
  note: string | null
}
export interface CatalogGate extends RecordId {
  code: string
  title: string
  criteria: string
  condition?: string
}
export interface CatalogDetail {
  node: CatalogNode
  norm: CatalogNorm | null
  candidates: CatalogEvidence[]
  evidences: CatalogEvidence[]
  incoming: CatalogRelation[]
  outgoing: CatalogRelation[]
  gates: CatalogGate[]
}
export interface LbsLevel {
  releaseId: string
  level: number
  title: string
  example: string
  required: boolean
}
export interface LbsNode {
  id: string
  parentId: string | null
  level: number
  nodeKind: LbsKind
  code: string
  name: string
  sortOrder: number
  archetypeId: string | null
  generated: boolean
}
export interface LbsRelation {
  fromNodeId: string
  toNodeId: string
  relationType: 'SERVES' | 'ENCLOSES' | 'PREV_LEVEL'
}
export interface SelectionInput {
  wbsCode: string
  titleOverride?: string | null
  specialty?: string
  rateSource?: RateSource
  selectedEvidenceCode?: string | null
  dailyRate?: string | null
  crewSize?: string | null
  defaultManualDays?: number | null
}
export interface CandidateRate extends Pick<CatalogEvidence, 'evidenceCode' | 'methodTitle' | 'equivalentCrew' | 'grade'> {
  output8h: string
  dailyRate: string
}
export interface CatalogSelection extends Required<SelectionInput> {
  title: string
  unit: CatalogUnit
  durationMode: DurationMode
  confidenceGrade: string
  candidates: CandidateRate[]
}
export interface CatalogAmount {
  wbsCode: string
  lotIndex: number
  quantity: string | null
  manualDurationDays: number | null
  crews: number
}
export interface CatalogLine extends CatalogAmount {
  lbsNodeId: string
  overrideMode: OverrideMode
  templateSourceKey: string | null
}
export interface Archetype {
  id: string
  name: string
  kind?: 'private' | 'common'
  area?: number
  boq: CatalogAmount[]
  spaces: { id: string; code: string; name: string; boq: CatalogAmount[] }[]
}
export interface CatalogFloorGroup {
  id: string
  floorIds: string[]
  floorMode: 'serial' | 'parallel'
  unitMode: 'serial' | 'parallel'
  overlapDays?: number
}
export interface CatalogSpecialty {
  specialty: string
  crews: number
  maxCrews: number
}
export interface CatalogDraft {
  selections: SelectionInput[]
  lbsNodes: LbsNode[]
  lbsRelations: LbsRelation[]
  archetypes: Archetype[]
  boq: CatalogLine[]
  execution: {
    crewContinuity: boolean
    maxCrews: number | null
    floorGroups?: CatalogFloorGroup[]
    specialties?: CatalogSpecialty[]
  }
}
export interface GateCheck {
  projectId: string
  taskId: string
  gateCode: string
  status: GateStatus
  note: string | null
  checkedAt: string | null
  checkedBy: string | null
}
// Catalog endpoints preserve ISO dates and exact decimal strings, including trailing zeros.
export interface CreateCatalogProject {
  id?: string
  name: string
  code?: string
  startDate: string
  location?: string
  description?: string
  catalogReleaseVersion?: string
}
export interface CatalogProject {
  projectId: string
  name: string
  code: string
  startDate: string
  location?: string
  description?: string
  setupMode: 'catalog_v2'
  catalogReleaseVersion: string
  release: Release
  setupRevision: number
  archetypes: Archetype[]
  execution: CatalogDraft['execution']
}
export interface CatalogWorkspace extends CatalogProject, CatalogDraft {
  selections: CatalogSelection[]
  selectionHash: string
  lbsLevels: LbsLevel[]
  gates: GateCheck[]
}
export interface CatalogBoqPreview {
  setupRevision: number
  selectionHash: string
  changes: (CatalogLine & {
    previous: string | null
    delta: string
    archetypeId?: string
    spaceId?: string
    targetLabel?: string
  })[]
}
export interface CatalogPreview {
  setupRevision: number
  selectionHash: string
  summary: { totalDays: number; criticalCount: number; milestones: number; resolvedRelations: number; gateCount: number }
  gateCounts: Record<string, number>
  dependencies: TaskDependency[]
  unresolvedRelations: (Pick<CatalogRelation, 'predecessorCode' | 'successorCode' | 'relType' | 'lagDays' | 'spatialScope'> & {
    successorTaskId: string
    message: string
    reason: 'omitted' | 'spatial' | 'cycle'
  })[]
  tasks: {
    id: string
    projectId: string
    name: string
    location: TaskLocation
    catalogWbsCode?: string
    lbsNodeId?: string
    durationMode?: DurationMode
    dailyRate: string | null
    crews: number
    volume: { value: string; unit: string }
    lotIndex?: number
    startDate: string
    finishDate: string
    durationDays: number
    isCritical: boolean
    isMilestone?: boolean
    gateCodes: string[]
  }[]
}
