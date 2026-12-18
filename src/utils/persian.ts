export function latinDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/٫/g, '.')
}
export function fa(value: string | number) {
  if (typeof value === 'number' && !Number.isFinite(value)) return '—'
  return String(value).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!)
}
export function searchKey(value: string) {
  return latinDigits(value)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u200c]/g, '')
    .toLowerCase()
}
