import { describe, expect, it } from 'vitest'
import { filterCatalog, flattenTree, visibleRows } from '../src/engines/catalogTree'
import { mockCatalog } from '../src/services/adapters/mock/catalog'

const nodes = await mockCatalog.tree('v1.0')
function rows(q = '', branch = '', schedulableOnly = false, folded: string[] = []) {
  return visibleRows(filterCatalog(nodes, { q, branch, schedulableOnly }), new Set(folded))
}

describe('published catalog browser', () => {
  it('keeps the path to nested code and normalized title hits', () => {
    for (const q of ['۰۴.۰۵.۰۳.۰۶', 'عرشه‌ فولادي']) {
      const result = rows(q)
      expect(result.map(r => r.node.code)).toEqual(['04', '04.05', '04.05.03', '04.05.03.06'])
      expect(result[0]!.codes).toEqual(['04.05.03.06'])
      expect(result[3]!.node).toMatchObject({ baseDailyRate: '100', candidateCount: 3 })
    }
    expect(rows('عرشه', '05')).toHaveLength(0)
    expect(rows('سرا ميك', '04', true).map(r => r.node.code)).toEqual(['04.09.07.02'])
  })
  it('retains schedulable packages at any depth and omits grouping rows', () => {
    const visible = rows('', '', true)
    expect(visible.map(r => r.node)).toEqual(flattenTree(nodes).filter(n => n.schedulable))
    expect(visible.find(r => r.node.code === '02.01')?.node.durationMode).toBe('manual_duration')
    expect(visible.find(r => r.node.code === '05.05.08')?.node.durationMode).toBe('milestone')
  })
  it('keeps group targets intact when collapsing and leaves the published tree unchanged', () => {
    const original = flattenTree(nodes)
    const folded = rows('', '04', false, ['04'])
    expect(folded).toHaveLength(1)
    expect(folded[0]!.codes).toEqual(rows('', '04', true).map(r => r.node.code))
    expect(rows().map(r => r.node)).toEqual(original)
  })
})
