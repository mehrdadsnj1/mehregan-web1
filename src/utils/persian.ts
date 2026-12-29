export function latinDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/٫/g, '.')
}
export function fa(value: string | number) {
  if (typeof value === 'number' && !Number.isFinite(value)) return '—'
  return String(value).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!)
}
export function faQuantity(value: string | number, unit: string) {
  return fa(value).replace('.', '٫') + ' ' + unit
}
export function searchKey(value: string) {
  return latinDigits(value)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u200c]/g, '')
    .toLowerCase()
}
const timestamp = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Tehran',
})
export function jalaliTime(iso: string) {
  return timestamp.format(new Date(iso))
}
const decimal = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 3 })
export function faNumber(value: number) {
  return decimal.format(value)
}
const rialFormat = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 })
export function faRial(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const sign = value < 0 ? '−' : ''
  return `${sign}${rialFormat.format(Math.abs(value))} ریال`
}
