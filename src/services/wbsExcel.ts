import { cellNumber, readWorkbook, writeWorkbook, type Sheet } from '../utils/excel'
import { disciplines, spaceTypes, type WbsLibrary, type MasterWbsItem } from '../types/wbs'
import type { InventoryItem } from '../types/warehouse'
import { isActivity, syncPredecessors, validateActivity, validateLibrary } from '../engines/wbsRules'
import { fa, searchKey } from '../utils/persian'

const columns = {
  فعالیت‌ها: [
    'شناسه',
    'نوع',
    'کد',
    'عنوان',
    'شناسه فصل',
    'رشته فصل',
    'واحد',
    'تخصص',
    'فضاها',
    'میانگین روزانه',
    'حداقل روزانه',
  ],
  اکیپ: ['شناسه فعالیت', 'تخصص', 'تعداد'],
  روابط: ['شناسه پیش‌نیاز', 'شناسه پس‌نیاز', 'نوع', 'تأخیر (روز)', 'هشدار فعالیت (روز)'],
  منابع: ['شناسه فعالیت', 'دسته', 'تخصص یا شناسه کالا', 'مقدار', 'واحد', 'مبنای مصرف', 'هشدار (روز)'],
}
const categories = { labor: 'نیروی انسانی', material: 'مصالح', tool: 'ابزار' }

export function exportWbs({ wbs, links }: WbsLibrary) {
  const rows: Record<keyof typeof columns, Sheet['rows']> = { فعالیت‌ها: [], اکیپ: [], روابط: [], منابع: [] }
  const activities = new Map(wbs.filter(isActivity).map((a) => [a.id, a]))
  for (const item of wbs) {
    if (item.kind === 'group') {
      rows.فعالیت‌ها.push([item.id, 'فصل', item.code, item.name, '', item.discipline])
      continue
    }
    const p = item.productivity
    rows.فعالیت‌ها.push([
      item.id,
      'فعالیت',
      item.code,
      item.name,
      item.parentId!,
      '',
      item.unit,
      item.specialty,
      item.spaceTypes.join('، '),
      p.averageDailyRate,
      p.minimumDailyRate,
    ])
    for (const c of p.baseCrew) rows.اکیپ.push([item.id, c.trade, c.count])
    for (const r of item.prerequisites) {
      if (r.kind === 'activity') continue
      const values =
        r.kind === 'labor'
          ? [r.trade, '', '', '']
          : [
              r.itemId,
              r.quantity.value,
              r.quantity.unit,
              r.kind === 'tool' ? '' : r.perUnit ? 'واحد' : 'کل فعالیت',
            ]
      rows.منابع.push([item.id, categories[r.kind], ...values, r.leadTimeDays])
    }
  }
  for (const l of links) {
    const rule = activities
      .get(l.successorId)
      ?.prerequisites.find((r) => r.kind === 'activity' && r.predecessorId === l.predecessorId)
    rows.روابط.push([l.predecessorId, l.successorId, l.type, l.lagDays, rule?.leadTimeDays ?? 0])
  }
  return writeWorkbook(
    (Object.keys(columns) as (keyof typeof columns)[]).map((name) => ({
      name,
      headers: columns[name],
      rows: rows[name],
    })),
  )
}

function choice<T extends string>(value: string, valid: readonly T[]): T {
  const found = valid.find((v) => v === value)
  if (!found) throw new Error('گزینه «' + value + '» معتبر نیست.')
  return found
}

function days(value: string) {
  const n = cellNumber(value)
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('روز هشدار باید عدد صحیح نامنفی باشد.')
  return n
}

export async function parseWbs(data: ArrayBuffer, items: InventoryItem[]): Promise<WbsLibrary> {
  const read = await readWorkbook(data)
  const library: WbsLibrary = { wbs: [], links: [] }
  const stock = new Map(items.map((item) => [item.id, item]))
  const index = new Map<string, MasterWbsItem>()
  const codes = new Set<string>()
  const rowNumbers = new Map<string, number>()
  function activity(id: string) {
    const item = index.get(id)
    if (item?.kind !== 'activity') throw new Error('شناسه فعالیت معتبر نیست.')
    return item
  }
  read('فعالیت‌ها', columns.فعالیت‌ها, (cells, row) => {
    const [
      id = '',
      kind = '',
      code = '',
      name = '',
      parent = '',
      discipline = '',
      unit = '',
      specialty = '',
      spaces = '',
      avg = '',
      min = '',
    ] = cells
    if (!id || !code || !name || index.has(id) || codes.has(searchKey(code)))
      throw new Error('شناسه، کد یا عنوان خالی است یا کد یا شناسه تکراری است.')
    const shared = { id, code, name }
    let item: MasterWbsItem
    if (kind === 'فصل' && !parent && !cells.slice(6).some(Boolean)) {
      item = { ...shared, kind: 'group', parentId: null, discipline: choice(discipline, disciplines) }
    } else if (kind === 'فعالیت' && parent && !discipline) {
      item = {
        ...shared,
        kind: 'activity',
        parentId: parent,
        unit,
        specialty,
        spaceTypes: spaces ? spaces.split(/[،,]/).map((s) => choice(s.trim(), spaceTypes)) : [],
        productivity: { averageDailyRate: cellNumber(avg), minimumDailyRate: cellNumber(min), baseCrew: [] },
        prerequisites: [],
      }
    } else throw new Error('نوع ردیف یا مشخصات فصل نادرست است.')
    codes.add(searchKey(code))
    index.set(id, item)
    rowNumbers.set(id, row)
    library.wbs.push(item)
  })
  if (!index.size) throw new Error('برگه فعالیت‌ها خالی است.')
  read('اکیپ', columns.اکیپ, ([id = '', trade = '', value = '']) => {
    const count = cellNumber(value)
    if (!trade || !Number.isSafeInteger(count) || count < 1) throw new Error('تخصص یا تعداد اکیپ معتبر نیست.')
    activity(id).productivity.baseCrew.push({ trade, count })
  })
  read('روابط', columns.روابط, ([predecessorId = '', successorId = '', type = '', lag = '', lead = '']) => {
    activity(predecessorId)
    const to = activity(successorId)
    const lagDays = cellNumber(lag || '0')
    if (
      !Number.isSafeInteger(lagDays) ||
      predecessorId === successorId ||
      to.prerequisites.some((r) => r.kind === 'activity' && r.predecessorId === predecessorId)
    )
      throw new Error('رابطه تکراری، دوری یا دارای تأخیر نامعتبر است.')
    to.prerequisites.push({ kind: 'activity', predecessorId, leadTimeDays: days(lead || '0') })
    library.links.push({
      predecessorId,
      successorId,
      type: choice(type, ['FS', 'SS', 'FF'] as const),
      lagDays,
    })
  })
  read(
    'منابع',
    columns.منابع,
    ([id = '', category = '', key = '', amount = '', unit = '', basis = '', lead = '']) => {
      const target = activity(id)
      const leadTimeDays = days(lead)
      if (category === categories.labor && key && !amount && !unit && !basis) {
        target.prerequisites.push({ kind: 'labor', trade: key, notify: 'projectManager', leadTimeDays })
        return
      }
      const kind = category === categories.material ? 'material' : 'tool'
      const value = cellNumber(amount)
      const item = stock.get(key)
      if (
        value <= 0 ||
        !item ||
        item.kind !== kind ||
        item.unit !== unit ||
        category !== categories[kind] ||
        !(kind === 'material' ? ['واحد', 'کل فعالیت'].includes(basis) : !basis)
      )
        throw new Error('مشخصات یا مقدار منبع با فهرست انبار سازگار نیست.')
      target.prerequisites.push({
        kind,
        itemId: key,
        quantity: { value, unit },
        notify: 'warehouseKeeper',
        leadTimeDays,
        ...(basis === 'واحد' && { perUnit: true }),
      })
    },
  )
  for (const item of library.wbs.filter(isActivity)) {
    try {
      if (index.get(item.parentId!)?.kind !== 'group') throw new Error('فصل فعالیت یافت نشد.')
      validateActivity(item, stock)
    } catch (e) {
      throw new Error('برگه فعالیت‌ها، ردیف ' + fa(rowNumbers.get(item.id)!) + ' — ' + (e as Error).message)
    }
  }
  syncPredecessors(library)
  validateLibrary(library, items)
  return library
}
