import {
  disciplines,
  spaceTypes,
  type MasterWbsDependency,
  type MasterWbsItem,
  type WbsActivity,
  type WbsLibrary,
} from '../types/wbs'
import type { InventoryItem } from '../types/warehouse'
import { searchKey } from '../utils/persian'

export function migrateWbs(items: MasterWbsItem[]) {
  for (const item of items) {
    if (item.kind === 'group') {
      item.discipline ??= disciplines.find((d) => d === item.name) ?? 'سازه'
    } else {
      item.spaceTypes ??= ['پذیرایی', 'مشاعات']
      item.specialty ??= item.productivity.baseCrew[0]?.trade ?? item.name
    }
  }
}

export function isActivity(item: MasterWbsItem): item is WbsActivity {
  return item.kind === 'activity'
}

export function touches(link: MasterWbsDependency, id: string) {
  return link.predecessorId === id || link.successorId === id
}

// Links are authoritative. Retain lead times on legacy activity prerequisites.
export function syncPredecessors({ wbs, links }: WbsLibrary) {
  const incoming = new Map<string, Set<string>>()
  for (const { predecessorId, successorId } of links) {
    const ids = incoming.get(successorId) ?? new Set<string>()
    ids.add(predecessorId)
    incoming.set(successorId, ids)
  }
  for (const item of wbs.filter(isActivity)) {
    const related = Array.from(incoming.get(item.id) ?? [], (predecessorId) => {
      const old = item.prerequisites.find((r) => r.kind === 'activity' && r.predecessorId === predecessorId)
      return { kind: 'activity' as const, predecessorId, leadTimeDays: old?.leadTimeDays ?? 0 }
    })
    item.prerequisites = [...related, ...item.prerequisites.filter((r) => r.kind !== 'activity')]
  }
}

export function validateDependencies(activities: WbsActivity[], links: MasterWbsDependency[]) {
  const nodes = new Map(activities.map((item) => [item.id, { count: 0, next: new Set<string>() }]))
  for (const link of links) {
    const { predecessorId, successorId, lagDays, type } = link
    const from = nodes.get(predecessorId),
      to = nodes.get(successorId)
    if (!from || !to) throw new Error('دو طرف رابطه باید فعالیت معتبر باشند.')
    if (from === to) throw new Error('فعالیت نمی‌تواند پیش‌نیاز خودش باشد.')
    if (from.next.has(successorId)) throw new Error('رابطه بین این دو فعالیت تکراری است.')
    if (!['FS', 'SS', 'FF'].includes(type) || !Number.isSafeInteger(lagDays))
      throw new Error('نوع رابطه یا تعداد روزهای تأخیر معتبر نیست.')
    from.next.add(successorId)
    to.count++
  }
  const queue = [...nodes.values()].filter((n) => n.count === 0)
  for (const node of queue) {
    for (const id of node.next) {
      const next = nodes.get(id)!
      if (--next.count === 0) queue.push(next)
    }
  }
  if (queue.length !== nodes.size) throw new Error('رابطه دوری بین فعالیت‌ها مجاز نیست.')
}

const positive = (n: number) => Number.isFinite(n) && n > 0
export function validateActivity(item: WbsActivity, stock: ReadonlyMap<string, InventoryItem>) {
  if (!item.unit.trim() || !item.specialty.trim()) throw new Error('واحد سنجش و تخصص را وارد کنید.')
  if (
    new Set(item.spaceTypes).size !== item.spaceTypes.length ||
    item.spaceTypes.some((s) => !spaceTypes.includes(s))
  )
    throw new Error('فضاهای انتخابی تکراری یا نامعتبر است.')
  const { averageDailyRate: avg, minimumDailyRate: min, baseCrew } = item.productivity
  if (!positive(avg) || !positive(min) || min > avg)
    throw new Error('راندمان‌ها باید مثبت باشند و حداقل از میانگین بیشتر نباشد.')
  if (
    !baseCrew.length ||
    baseCrew.some((c) => !c.trade.trim() || !Number.isSafeInteger(c.count) || c.count < 1)
  )
    throw new Error('حداقل یک تخصص با تعداد صحیح و مثبت برای اکیپ وارد کنید.')
  const used = new Set<string>()
  for (const r of item.prerequisites) {
    if (!Number.isSafeInteger(r.leadTimeDays) || r.leadTimeDays < 0)
      throw new Error('زمان هشدار باید عدد صحیح و نامنفی باشد.')
    if (r.kind === 'activity') continue
    if (r.kind === 'labor') {
      if (!r.trade.trim() || r.notify !== 'projectManager')
        throw new Error('عنوان پیمانکار یا نیروی انسانی معتبر نیست.')
    } else {
      const material = stock.get(r.itemId)
      if (
        !material ||
        material.kind !== r.kind ||
        material.unit !== r.quantity.unit ||
        r.notify !== 'warehouseKeeper'
      )
        throw new Error('نوع، شناسه یا واحد منبع با فهرست انبار سازگار نیست.')
      if (!positive(r.quantity.value) || (r.kind === 'tool' && r.perUnit))
        throw new Error('مقدار مصرف یا تعداد ابزار باید مثبت و معتبر باشد.')
    }
    const key = r.kind === 'labor' ? 'labor:' + searchKey(r.trade) : 'item:' + r.itemId
    if (used.has(key)) throw new Error('این منبع تکراری است.')
    used.add(key)
  }
}

export function validateLibrary({ wbs, links }: WbsLibrary, items: InventoryItem[]) {
  const stock = new Map(items.map((item) => [item.id, item]))
  const index = new Map(wbs.map((item) => [item.id, item]))
  const codes = new Set<string>()
  if (index.size !== wbs.length) throw new Error('شناسه تکراری در ساختار شکست وجود دارد.')
  for (const item of wbs) {
    const code = searchKey(item.code)
    if (!item.id.trim() || !code || !item.name.trim()) throw new Error('شناسه، کد و عنوان الزامی است.')
    if (codes.has(code)) throw new Error('کد تکراری است «' + item.code + '»')
    codes.add(code)
    if (item.kind === 'group') {
      if (item.parentId !== null || !disciplines.includes(item.discipline))
        throw new Error('فصل یا رشته معتبر نیست.')
    } else {
      if (!item.parentId || index.get(item.parentId)?.kind !== 'group')
        throw new Error('فصل فعالیت معتبر نیست.')
      try {
        validateActivity(item, stock)
      } catch (e) {
        throw new Error(item.name + ' — ' + (e as Error).message)
      }
    }
  }
  validateDependencies(wbs.filter(isActivity), links)
}
