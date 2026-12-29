import { Decimal } from 'decimal.js'
import { toJalaali } from 'jalaali-js'
import { anchor } from '../../../engines/projectWizard'
import { jalaliTime } from '../../../utils/persian'

const dates = new Set([
  'startDate',
  'finishDate',
  'availableFrom',
  'date',
  'today',
  'start',
  'end',
  'finish',
  'measuredDate',
  'finalizedAtJalali',
  'neededBy',
  'requiredBy',
  'expectedDelivery',
  'from',
  'to',
  'through',
])
const decimals = new Set([
  'averageDailyRate',
  'minimumDailyRate',
  'dailyRate',
  'area',
  'progressPercent',
  'approvedQuantity',
  'hoursWorked',
  'onHand',
  'reorderThreshold',
  'issued',
  'reported',
  'variance',
  'variancePercent',
  'threshold',
  'allowableWastePercent',
  'missing',
  'required',
  'volumeValue',
  'percent',
  'measuredPercent',
  'finalPercent',
  'planned',
  'actual',
])

type Direction = 'encode' | 'decode'

function calendarDate(key: string, value: string, direction: Direction) {
  try {
    if (direction === 'encode') {
      if (key === 'expectedDelivery' && !value.trim()) return null
      return anchor(value.trim()).iso
    }
    if (key === 'date' && /^\d{4}-\d{2}-\d{2}T.+(Z|[+-]\d\d:\d\d)$/.test(value)) return jalaliTime(value)
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [year, month, day] = value.split('-').map(Number) as [number, number, number]
      const { jy, jm, jd } = toJalaali(year, month, day)
      const jalali = `${jy}/${jm}/${jd}`
      if (anchor(jalali).iso === value) return jalali
    }
  } catch {
    // Normalize invalid calendar values and out-of-range conversion errors.
  }
  throw new Error('تاریخ تقویمی معتبر نیست.')
}

function decimal(value: unknown, direction: Direction) {
  if (direction === 'encode') {
    if (typeof value === 'number' && Number.isFinite(value)) return new Decimal(value).toFixed()
  } else if (typeof value === 'string' && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(value)) {
    const precise = new Decimal(value)
    const result = precise.toNumber()
    if (Number.isFinite(result) && precise.equals(result)) return result
  }
  throw new Error('مقدار اعشاری نامعتبر یا خارج از دقت قابل پشتیبانی است.')
}

function mapField(key: string, value: unknown, row: object, direction: Direction): unknown {
  if (value === undefined || value === null) return value
  if (key === 'passwordHash' || key === 'passwordSalt')
    throw new Error('اطلاعات محرمانه در داده‌های سرویس مجاز نیست.')
  // Dashboard links carry opaque query strings, including a variance ID.
  if (key === 'query') return value
  if (key === 'variance' && typeof value === 'boolean' && 'weekly' in row) return value
  if (key.endsWith('Rial') && !Number.isSafeInteger(value))
    throw new Error('مبلغ ریالی باید عدد صحیح در محدوده مجاز باشد.')
  if (typeof value === 'object') return mapValues(value, direction)
  if (direction === 'encode' && (key === 'avatarUrl' || key === 'signatureUrl') && value === '') return null
  if (dates.has(key) && typeof value === 'string') return calendarDate(key, value, direction)

  // Selector values are identifiers. Procurement rows also have a formatted quantity label.
  const amount =
    key === 'value' && !('label' in row) && ('unit' in row || ('source' in row && row.source === 'manual'))
  const quantity = key === 'quantity' && !('request' in row)
  if (amount || quantity || decimals.has(key)) return decimal(value, direction)
  return value
}

function mapValues(value: unknown, direction: Direction): unknown {
  if (Array.isArray(value)) return value.map((item) => mapValues(item, direction))
  if (!value || typeof value !== 'object') return value
  // Catalog tasks can use all 18 digits of NUMERIC(18,6). Keep their original text
  // for display while preserving the numeric projection used by legacy charts.
  if ('catalogWbsCode' in value && value.catalogWbsCode && 'volume' in value && 'dailyRate' in value) {
    const { volume, dailyRate, ...rest } = value
    if (volume && typeof volume === 'object' && 'value' in volume && 'unit' in volume) {
      const fields = mapValues(rest, direction) as Record<string, unknown>
      if (direction === 'decode') {
        const numeric = (v: unknown) => {
          if (typeof v !== 'string' || !/^\d{1,12}(\.\d{1,6})?$/.test(v))
            throw new Error('مقدار اعشاری فعالیت معتبر نیست.')
          return Number(v)
        }
        return {
          ...fields, volume: { unit: volume.unit, value: numeric(volume.value), exactValue: volume.value },
          dailyRate: dailyRate === null ? null : numeric(dailyRate),
          ...(dailyRate !== null && { exactDailyRate: dailyRate }),
        }
      }
      const rate = fields.exactDailyRate ?? (dailyRate === null ? null : decimal(dailyRate, direction))
      delete fields.exactDailyRate
      return { ...fields, dailyRate: rate, volume: { unit: volume.unit,
        value: 'exactValue' in volume ? volume.exactValue : decimal(volume.value, direction) } }
    }
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, mapField(key, item, value, direction)]),
  )
}

export function toWire(value: unknown): unknown {
  return mapValues(value, 'encode')
}

export function fromWire<T>(value: unknown): T {
  return mapValues(value, 'decode') as T
}
