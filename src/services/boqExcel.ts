import type { BoqLine, Project, UnitType } from '../types/project'
import type { MasterWbsItem, WbsActivity } from '../types/wbs'
import { selected, spaceLabel } from '../engines/boq'
import { conflict, withMatrix } from '../engines/boqExpansion'
import { isActivity } from '../engines/wbsRules'
import { cellNumber, readWorkbook, writeWorkbook, type Sheet } from '../utils/excel'
import { fa } from '../utils/persian'

const unavailable = '—'
function layout(project: Project, wbs: MasterWbsItem[]) {
  return project.unitTypes.map((unit, i) => {
    const safe =
      unit.name
        .replace(/[\\/?*:[\]']/g, ' ')
        .trim()
        .slice(0, 24)
        .trim() || 'تیپ'
    const name = fa(i + 1) + ' - ' + safe
    const headers = ['کد فعالیت', 'فعالیت', 'واحد', ...unit.spaces.map(spaceLabel), 'شناسه الگو']
    const activities = wbs.filter(isActivity).filter((a) => unit.spaces.some((s) => selected(unit, s, a)))
    // Bind quantities to stable IDs even when room names or WBS codes are reused.
    const key = (item: WbsActivity) =>
      JSON.stringify([
        project.id,
        unit.id,
        item.id,
        ...unit.spaces.map((s) => (selected(unit, s, item) ? s.id : null)),
      ])
    return { name, unit, headers, activities, key }
  })
}

function matrixMetadata(project: Project) {
  const { id, selectionHash, matrixRevision } = withMatrix(project)
  return { projectId: id, selectionHash, matrixRevision }
}

export function boqTemplate(project: Project, wbs: MasterWbsItem[]): Sheet[] {
  const workbookMeta = matrixMetadata(project)
  return layout(project, wbs).map(({ name, headers, activities, unit, key }, i) => ({
    ...(i === 0 && { workbookMeta }),
    name,
    headers,
    hideLastColumn: true,
    rows: activities.map((a) => [
      a.code,
      a.name,
      a.unit,
      ...unit.spaces.map((s) => (selected(unit, s, a) ? '' : unavailable)),
      key(a),
    ]),
  }))
}
export function exportBoq(project: Project, wbs: MasterWbsItem[]) {
  return writeWorkbook(boqTemplate(project, wbs))
}

export type BoqChange = BoqLine & { label: string }
function parseCells(cells: string[], unit: UnitType, item: WbsActivity) {
  const changes: BoqChange[] = []
  unit.spaces.forEach((s, i) => {
    const raw = cells[3 + i]!
    if (!raw) return
    if (!selected(unit, s, item)) {
      if (raw !== unavailable) throw new Error('فعالیت برای «' + spaceLabel(s) + '» قابل انتخاب نیست.')
      return
    }
    const value = cellNumber(raw)
    if (value < 0) throw new Error('مقدار «' + spaceLabel(s) + '» نباید منفی باشد.')
    changes.push({
      unitTypeId: unit.id,
      spaceId: s.id,
      wbsItemId: item.id,
      quantity: { value, unit: item.unit },
      label: [unit.name, spaceLabel(s), item.name].join(' • '),
    })
  })
  return changes
}

export async function parseBoq(data: ArrayBuffer, project: Project, wbs: MasterWbsItem[]) {
  const sheets = layout(project, wbs)
  const read = await readWorkbook(
    data,
    sheets.map((s) => s.name),
    {
      expected: matrixMetadata(project),
      mismatch: conflict(
        'STALE_BOQ_TEMPLATE',
        'شناسه الگوی متره قدیمی است. فضاها یا فعالیت‌های انتخابی تغییر کرده‌اند. الگوی جدید را دانلود کنید.',
      ),
    },
  )
  const changes: BoqChange[] = []
  for (const { name, unit, headers, activities, key } of sheets) {
    const byKey = new Map(activities.map((a) => [key(a), a]))
    const seen = new Set<string>()
    read(name, headers, (cells) => {
      const item = byKey.get(cells[cells.length - 1]!)
      if (!item || cells[0] !== item.code || cells[1] !== item.name)
        throw new Error('شناسه یا مشخصات فعالیت با الگوی فعلی پروژه سازگار نیست.')
      if (item.unit !== cells[2]) throw new Error('واحد اندازه‌گیری فعالیت تغییر کرده است.')
      if (seen.has(item.id)) throw new Error('فعالیت تکراری است.')
      seen.add(item.id)
      changes.push(...parseCells(cells, unit, item))
    })
    if (seen.size !== activities.length)
      throw new Error('ردیف‌های فعالیت در برگه «' + name + '» کامل نیستند.')
  }
  if (!changes.length) throw new Error('هیچ مقدار متره‌ای در برگه‌های فایل وارد نشده است.')
  return changes
}
