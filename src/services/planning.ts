import type {Contractor} from '../types/statement'
import { j2d, d2j } from 'jalaali-js'
import { expandProject, calculateCPM } from '../engines/scheduler'
import type { MasterWbsItem, MasterWbsDependency } from '../types/wbs'
import type { Project, UnitType, JalaliDate } from '../types/project'
import type { InventoryItem } from '../types/warehouse'

export const projectId = 'mehrgan-2'
export const area = (value: number) => ({ value, unit: 'مترمربع' })
export function date(offset: number): JalaliDate {
  const { jy, jm, jd } = d2j(j2d(1405, 1, 26) + offset)
  return `${jy}/${jm}/${jd}`
}
const trades = [
  ['wall', 'دیوارچینی', 'بنا', 25, 'block', 'بلوک سبک', 'عدد', 12, 4200, 1, 'سازه گستر'],
  ['plaster', 'اندود گچ', 'گچ‌کار', 35, 'gypsum', 'گچ سفید', 'کیلوگرم', 7, 1600, 2, 'سپیدکاران'],
  ['floor', 'کفسازی', 'کف‌ساز', 40, 'cement', 'سیمان', 'کیسه', 0.4, 180, 1, 'بتن آرا'],
  ['ceiling', 'کناف‌کاری', 'نصاب کناف', 30, 'panel', 'پنل گچی', 'برگ', 0.5, 84, 7, 'سقف نو'],
  ['tile', 'سرامیک‌کاری', 'کاشی‌کار', 16, 'ceramic', 'سرامیک پرسلان', 'مترمربع', 1.07, 6, 15, 'طرح ماندگار'],
] as const
export function projectInventory(projectId: string, demo = false) {
  const items: InventoryItem[] = trades.map(([, , , , id, name, unit, , onHand, leadTimeDays]) => ({
    id,
    name,
    unit,
    onHand,
    leadTimeDays,
    projectId,
    kind: 'material',
    reorderThreshold: 4,
  }))
  items.push(
    {
      projectId,
      kind: 'material',
      id: 'glue',
      name: 'چسب کاشی',
      unit: 'کیلوگرم',
      onHand: 0,
      leadTimeDays: 2,
      reorderThreshold: 25,
    },
    {
      projectId,
      id: 'laser',
      name: 'تراز لیزری',
      unit: 'دستگاه',
      onHand: 4,
      leadTimeDays: 2,
      reorderThreshold: 1,
      kind: 'tool',
    },
  )
  return demo ? items : items.map((item) => ({ ...item, onHand: 0 }))
}
export function seedPlan() {
  const items = projectInventory(projectId, true)
  const links: MasterWbsDependency[] = []
  const wbs: MasterWbsItem[] = (['سفت‌کاری', 'نازک‌کاری'] as const).map((name, i) => ({
    id: 'group' + i,
    code: String(i + 1),
    name,
    parentId: null,
    kind: 'group',
    discipline: name,
  }))
  trades.forEach(([id, name, trade, rate, itemId, , unit, value, , leadTimeDays], i) => {
    const predecessorId = trades[i - 1]?.[0]
    if (predecessorId)
      links.push({ predecessorId, successorId: id, type: 'FS', lagDays: id === 'tile' ? 4 : 0 })
    wbs.push({
      id,
      name,
      code: i ? '2.' + i : '1.1',
      parentId: i ? 'group1' : 'group0',
      kind: 'activity',
      unit: area(1).unit,
      specialty: trade,
      spaceTypes: ['پذیرایی', 'مشاعات'],
      productivity: {
        averageDailyRate: rate,
        minimumDailyRate: Math.floor(rate * 0.8),
        baseCrew: [
          { trade, count: 1 },
          { trade: 'کارگر', count: 2 },
        ],
      },
      prerequisites: [
        ...(predecessorId ? [{ kind: 'activity' as const, predecessorId, leadTimeDays: 0 }] : []),
        { kind: 'labor', trade, notify: 'projectManager', leadTimeDays: 15 },
        {
          kind: 'tool',
          itemId: 'laser',
          quantity: { value: 1, unit: 'دستگاه' },
          notify: 'warehouseKeeper',
          leadTimeDays: 2,
        },
        { kind: 'material', perUnit: true, itemId, quantity: { value, unit }, leadTimeDays, notify: 'warehouseKeeper' },
        ...(id === 'tile'
          ? [
              {
                kind: 'material' as const,
                itemId: 'glue',
                perUnit: true,
                quantity: { value: 4, unit: 'کیلوگرم' },
                notify: 'warehouseKeeper' as const,
                leadTimeDays: 2,
              },
            ]
          : []),
      ],
    })
  })
  // Library examples outside this project's BOQ.
  wbs.push(
    { kind: 'group', id: 'structure', code: '3', name: 'فونداسیون و اسکلت', discipline: 'سازه', parentId: null },
    { kind: 'group', id: 'services', code: '4', name: 'تأسیسات', discipline: 'تأسیسات', parentId: null },
  )
  for (const [id, parentId, code, name, specialty, unit, rate] of [
    ['footing', 'structure', '3.1', 'آرماتوربندی پی', 'آرماتوربند', 'کیلوگرم', 450],
    ['columns', 'structure', '3.2', 'بتن‌ریزی ستون‌ها', 'بتن‌ریز', 'مترمکعب', 12],
    ['conduit', 'services', '4.1', 'لوله‌گذاری برق', 'برق‌کار', 'مترطول', 40],
    ['plumbing', 'services', '4.2', 'لوله‌کشی آب', 'لوله‌کش', 'مترطول', 30],
  ] as const) {
    wbs.push({
      id, parentId, code, name, specialty, unit, kind: 'activity',
      spaceTypes: parentId === 'structure' ? ['مشاعات'] : ['کل واحد', 'مشاعات'],
      productivity: {
        averageDailyRate: rate,
        minimumDailyRate: Math.floor(rate * 0.8),
        baseCrew: [{ trade: specialty, count: 1 }, { trade: 'کارگر', count: 2 }],
      },
      prerequisites: [{ kind: 'labor', trade: specialty, leadTimeDays: 15, notify: 'projectManager' }],
    })
  }
  const contractors:Contractor[] = trades.map(([id, , trade, , , , , , , , name]) => ({
    id: 'company-' + id,
    name,
    trade,
  }))
  const unitTypes: UnitType[] = ['A', 'B', 'common'].map((id, i) => ({
    id,
    name: i === 2 ? 'مشاعات' : 'تیپ ' + id,
    kind: i === 2 ? 'common' : 'private',
    spaces: [
      { id: id + '-1', number: 1, name: i === 2 ? 'راهرو' : 'پذیرایی', wbsItemIds: trades.map((t) => t[0]) },
    ],
  }))
  const project: Project = {
    id: projectId,
    name: 'برج مسکونی مهرگان ۲',
    startDate: date(0),
    unitTypes,
    floorGroups: [
      {
        id: 'typical',
        floorMode: 'parallel',
        unitMode: 'parallel',
        unitsPerFloor: unitTypes.map((t) => ({ unitTypeId: t.id, count: 1 })),
        floors: [1, 2, 3, 4].map((number) => ({
          number,
          id: 'f' + number,
          units: unitTypes.map((t) => ({
            id: number + t.id,
            unitTypeId: t.id,
            label: t.kind === 'common' ? t.name : 'واحد ' + number + t.id,
          })),
        })),
      },
    ],
    boq: unitTypes.flatMap((t, i) =>
      trades.map(([wbsItemId], j) => ({
        unitTypeId: t.id,
        spaceId: t.spaces[0]!.id,
        wbsItemId,
        quantity: area(
          [
            [25, 35, 30, 30, 30],
            [24, 32, 28, 28, 28],
            [20, 25, 18, 18, 18],
          ][i]![j]!,
        ),
      })),
    ),
  }
  const network = expandProject(project, wbs, links, {
    crewContinuity: true,
    assignments: new Map(
      trades.map(([id], i) => [
        id,
        { contractorId: contractors[i]!.id, crewId: 'crew-' + id, crews: 1, maxCrews: 3 },
      ]),
    ),
  })
  const cpm = calculateCPM(network)
  const tasks = network.tasks.map((t) => ({ ...t }))
  const target = tasks.find((t) => t.location.unitId === '3A' && t.wbsItemId === 'tile')!
  const start = 15 - cpm.tasks.find((t) => t.taskId === target.id)!.es
  project.startDate = date(start)
  const schedule = cpm.tasks.map((t) => ({
    ...t,
    startDate: date(start + t.es),
    finishDate: date(start + t.ef - 1),
  }))
  return {
    projects: [project],
    items,
    contractors,
    wbs,
    links,
    tasks,
    schedule,
    dependencies: [...network.dependencies],
  }
}
