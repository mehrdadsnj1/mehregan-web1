import type { CatalogTreeNode, DurationMode } from '../types/catalog'
import { searchKey } from '../utils/persian'

export const durationLabels: Record<DurationMode, string> = {
  rate_based: 'نرخ‌محور',
  manual_duration: 'مدت دستی',
  milestone: 'نقطه عطف',
}

export function flattenTree(nodes: CatalogTreeNode[]): CatalogTreeNode[] {
  return nodes.flatMap(node => [node, ...flattenTree(node.children)])
}

export interface CatalogRow {
  node: CatalogTreeNode
  codes: string[]
  children: CatalogRow[]
}

export function filterCatalog(
  nodes: CatalogTreeNode[],
  filters: { q: string; branch: string; schedulableOnly: boolean },
) {
  const key = searchKey(filters.q)

  // Compute checkbox targets before folding groups so they include hidden
  // descendants but never silently add activities excluded by the search.
  function visit(node: CatalogTreeNode): CatalogRow[] {
    const children = node.children.flatMap(visit)
    if (filters.schedulableOnly && !node.schedulable) return children
    const match = !key || node.code.includes(key) || searchKey(node.title).includes(key)
    if (!match && !children.length) return []
    const codes = children.flatMap(child => child.codes)
    if (match && node.schedulable) codes.unshift(node.code)
    return [{ node, codes, children }]
  }

  return nodes.filter(node => !filters.branch || node.code === filters.branch).flatMap(visit)
}

export function visibleRows(rows: CatalogRow[], collapsed: ReadonlySet<string>): CatalogRow[] {
  return rows.flatMap(row =>
    collapsed.has(row.node.code) ? [row] : [row, ...visibleRows(row.children, collapsed)],
  )
}
