import type {
  Archetype,
  CatalogFloorGroup,
  CatalogWorkspace,
  LbsKind,
  LbsNode,
} from '../types/catalog'
import { uuid } from '../utils/crypto'
import { fa } from '../utils/persian'

export const kinds: Record<LbsKind, string> = {
  site: 'کل پروژه',
  block: 'بلوک',
  floor: 'طبقه',
  section: 'بخش / واحد',
  space: 'فضا',
  zone: 'زون',
  riser: 'رایزر',
  facade: 'نما',
  common: 'مشاعات',
}
export const standardLevels = ['site', 'block', 'floor', 'section', 'space', 'zone']

export function kindsBelow(parent: LbsNode) {
  return (Object.keys(kinds) as LbsKind[]).filter((k) => {
    const level = standardLevels.indexOf(k) + 1
    return level > parent.level || (!level && parent.level < 6)
  })
}

export function location(kind: LbsKind, name: string, parent?: LbsNode, order = 0): LbsNode {
  const level = standardLevels.indexOf(kind) + 1 || (parent?.level ?? 0) + 1
  return {
    id: uuid(),
    level,
    name: name.trim(),
    code: kind + '-' + (order + 1),
    nodeKind: kind,
    generated: false,
    parentId: parent?.id ?? null,
    archetypeId: null,
    sortOrder: order,
  }
}

// Space IDs must match the server so a link can target a room before the first save.
export function expandNodes(nodes: LbsNode[], types: Archetype[]): LbsNode[] {
  const byType = new Map(types.map((t) => [t.id, t]))
  const explicit = nodes.filter((n) => !n.generated)
  const result = [...explicit]
  for (const n of explicit) {
    if (!n.archetypeId) continue
    const type = byType.get(n.archetypeId)
    type?.spaces.forEach((s, sortOrder) =>
      result.push({
        id: n.id + '/' + s.id,
        level: 5,
        nodeKind: 'space',
        name: s.name,
        code: s.code,
        generated: true,
        parentId: n.id,
        archetypeId: n.archetypeId,
        sortOrder,
      }),
    )
  }
  return result.sort((a, b) => a.level - b.level || a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
}

export function locationTree(nodes: LbsNode[]) {
  const groups = new Map<string | null, LbsNode[]>()
  for (const node of nodes) {
    if (!groups.has(node.parentId)) groups.set(node.parentId, [])
    groups.get(node.parentId)!.push(node)
  }
  const ordered: LbsNode[] = []
  function visit(parent: string | null) {
    for (const node of groups.get(parent) ?? []) {
      ordered.push(node)
      visit(node.id)
    }
  }
  visit(null)
  return ordered
}

export function reconcileLocations(d: CatalogWorkspace) {
  const tree = locationTree(expandNodes(d.lbsNodes, d.archetypes))
  const ids = new Set(tree.map((n) => n.id))
  d.lbsNodes = tree.filter((n) => !n.generated)
  d.lbsRelations = d.lbsRelations.filter((r) => ids.has(r.fromNodeId) && ids.has(r.toNodeId))
  d.boq = d.boq.filter((l) => ids.has(l.lbsNodeId))
  if (d.execution.floorGroups) {
    const floorIds = new Set(d.lbsNodes.filter((n) => n.nodeKind === 'floor').map((n) => n.id))
    d.execution.floorGroups = d.execution.floorGroups
      .map((g) => ({ ...g, floorIds: g.floorIds.filter((fid) => floorIds.has(fid)) }))
      .filter((g) => g.floorIds.length > 0)
  }
}

export function isAdvancedNode(n: LbsNode) {
  if (n.generated) return false
  if (n.nodeKind === 'site' || n.nodeKind === 'floor') return false
  if (n.nodeKind === 'section' && n.archetypeId) return false
  return true
}

export function siteNode(d: CatalogWorkspace) {
  let root = d.lbsNodes.find((n) => n.level === 1 && n.nodeKind === 'site')
  if (!root) {
    root = location('site', 'کل پروژه')
    d.lbsNodes.unshift(root)
  }
  return root
}

export function floorNodes(d: CatalogWorkspace) {
  return d.lbsNodes
    .filter((n) => !n.generated && n.nodeKind === 'floor')
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
}

export function floorUnitsOf(d: CatalogWorkspace, floorId: string, archetypeId?: string) {
  return d.lbsNodes
    .filter(
      (n) =>
        !n.generated &&
        n.nodeKind === 'section' &&
        n.parentId === floorId &&
        (archetypeId === undefined ? !!n.archetypeId : n.archetypeId === archetypeId),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
}

export function syncFloorGroups(d: CatalogWorkspace): CatalogFloorGroup[] {
  const floors = floorNodes(d)
  const floorIds = new Set(floors.map((f) => f.id))
  const existing = (d.execution.floorGroups ?? [])
    .map((g) => ({ ...g, floorIds: g.floorIds.filter((id) => floorIds.has(id)) }))
    .filter((g) => g.floorIds.length > 0)
  const assigned = new Set(existing.flatMap((g) => g.floorIds))
  const orphans = floors.filter((f) => !assigned.has(f.id)).map((f) => f.id)
  if (orphans.length) {
    existing.push({
      id: uuid(),
      floorIds: orphans,
      floorMode: 'parallel',
      unitMode: 'parallel',
      overlapDays: 0,
    })
  }
  d.execution.floorGroups = existing
  return d.execution.floorGroups
}

export function ensureBuildingScaffold(d: CatalogWorkspace) {
  const root = siteNode(d)
  if (!d.archetypes.length && !floorNodes(d).length && !d.lbsNodes.some(isAdvancedNode)) {
    const typeA: Archetype = {
      id: uuid(),
      name: 'تیپ A',
      kind: 'private',
      area: 0,
      boq: [],
      spaces: [{ id: uuid(), code: 'room-1', name: 'پذیرایی ۱', boq: [] }],
    }
    d.archetypes.push(typeA)
    const f1 = location('floor', 'طبقه ۱', root, 1)
    d.lbsNodes.push(f1)
    const u1: LbsNode = {
      ...location('section', 'واحد ۱ (تیپ A)', f1, 1),
      archetypeId: typeA.id,
    }
    d.lbsNodes.push(u1)
    d.execution.floorGroups = [
      { id: uuid(), floorIds: [f1.id], floorMode: 'parallel', unitMode: 'parallel', overlapDays: 0 },
    ]
  } else {
    syncFloorGroups(d)
  }
}

export function groupTypeCount(d: CatalogWorkspace, group: CatalogFloorGroup, archetypeId: string) {
  const first = group.floorIds[0]
  return first ? floorUnitsOf(d, first, archetypeId).length : 0
}

export function unitNameFor(archetype: Archetype, index: number) {
  if (archetype.kind === 'common') return index > 1 ? archetype.name + ' ' + fa(index) : archetype.name
  return 'واحد ' + fa(index) + ' · ' + archetype.name
}

export function setGroupTypeCount(
  d: CatalogWorkspace,
  group: CatalogFloorGroup,
  archetype: Archetype,
  nextCount: number,
) {
  const count = Math.max(0, Math.min(200, Math.floor(Number.isFinite(nextCount) ? nextCount : 0)))
  for (const floorId of group.floorIds) {
    const floor = d.lbsNodes.find((n) => n.id === floorId)
    if (!floor) continue
    const current = floorUnitsOf(d, floorId, archetype.id)
    if (count > current.length) {
      let maxOrder = Math.max(0, ...d.lbsNodes.filter((n) => n.parentId === floorId).map((n) => n.sortOrder))
      for (let i = current.length + 1; i <= count; i++) {
        maxOrder += 1
        d.lbsNodes.push({
          ...location('section', unitNameFor(archetype, i), floor, maxOrder),
          archetypeId: archetype.id,
        })
      }
    } else if (count < current.length) {
      const removeIds = new Set(current.slice(count).map((n) => n.id))
      d.lbsNodes = d.lbsNodes.filter((n) => !removeIds.has(n.id))
    }
  }
  reconcileLocations(d)
}

export function addFloorToGroup(d: CatalogWorkspace, group?: CatalogFloorGroup) {
  const root = siteNode(d)
  const floors = floorNodes(d)
  const parent =
    (group?.floorIds[0]
      ? d.lbsNodes.find((n) => n.id === d.lbsNodes.find((f) => f.id === group.floorIds[0])?.parentId)
      : undefined) ?? root
  const maxOrder = Math.max(0, ...floors.map((f) => f.sortOrder))
  const label = 'طبقه ' + fa(floors.length + 1)
  const floor = location('floor', label, parent, maxOrder + 1)
  d.lbsNodes.push(floor)

  let targetGroup = group
  const counts: { archetype: Archetype; count: number }[] = []
  if (group) {
    for (const t of d.archetypes) {
      counts.push({ archetype: t, count: groupTypeCount(d, group, t.id) })
    }
    group.floorIds.push(floor.id)
  } else {
    targetGroup = {
      id: uuid(),
      floorIds: [floor.id],
      floorMode: 'parallel',
      unitMode: 'parallel',
      overlapDays: 0,
    }
    d.execution.floorGroups = [...(d.execution.floorGroups ?? []), targetGroup]
    if (d.archetypes[0]) counts.push({ archetype: d.archetypes[0], count: 1 })
  }

  let order = 0
  for (const { archetype, count } of counts) {
    for (let i = 1; i <= count; i++) {
      order += 1
      d.lbsNodes.push({
        ...location('section', unitNameFor(archetype, i), floor, order),
        archetypeId: archetype.id,
      })
    }
  }
  return floor
}

export function removeFloorFromGroup(d: CatalogWorkspace, group: CatalogFloorGroup, floorId: string) {
  d.lbsNodes = d.lbsNodes.filter((n) => n.id !== floorId)
  group.floorIds = group.floorIds.filter((id) => id !== floorId)
  reconcileLocations(d)
}

export function splitFloorGroup(d: CatalogWorkspace, groupIndex: number) {
  const groups = syncFloorGroups(d)
  const group = groups[groupIndex]
  if (!group || group.floorIds.length <= 1) return
  const split: CatalogFloorGroup[] = group.floorIds.map((fid, i) => ({
    ...group,
    id: i ? uuid() : group.id,
    floorIds: [fid],
  }))
  groups.splice(groupIndex, 1, ...split)
}

export function syncSpecialties(d: CatalogWorkspace) {
  const activeNames = [
    ...new Set(d.selections.filter((s) => s.durationMode !== 'milestone').map((s) => s.specialty)),
  ]
  const existing = new Map((d.execution.specialties ?? []).map((s) => [s.specialty, s]))
  d.execution.specialties = activeNames.map((specialty) => {
    const prev = existing.get(specialty)
    return prev ? { ...prev } : { specialty, crews: 1, maxCrews: 3 }
  })
  return d.execution.specialties
}

export function buildingSummary(d: CatalogWorkspace) {
  const floors = floorNodes(d).length
  const types = new Map(d.archetypes.map((t) => [t.id, t]))
  let units = 0
  let common = 0
  for (const n of d.lbsNodes) {
    if (!n.generated && n.nodeKind === 'section' && n.archetypeId) {
      if (types.get(n.archetypeId)?.kind === 'common') common += 1
      else units += 1
    }
  }
  return { floors, units, common, activities: d.selections.length }
}
