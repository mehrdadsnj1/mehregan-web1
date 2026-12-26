import { fa, latinDigits } from './persian'

type Cell = string | number
export interface Sheet {
  name: string
  headers: readonly string[]
  rows: Cell[][]
  hideLastColumn?: boolean
  workbookMeta?: Record<string, Cell>
}

async function workbook() {
  const { default: ExcelJS } = await import('exceljs')
  return new ExcelJS.Workbook()
}

export async function writeWorkbook(sheets: Sheet[]): Promise<ArrayBuffer> {
  const book = await workbook()
  for (const { name, rows, headers, hideLastColumn } of sheets) {
    const sheet = book.addWorksheet(name, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] })
    sheet.columns = headers.map((header, i) => ({
      header,
      width: Math.min(42, Math.max(16, header.length + 5, ...rows.map((r) => String(r[i]).length + 3))),
    }))
    sheet.addRows(rows)
    if (hideLastColumn) sheet.getColumn(headers.length).hidden = true
    const head = sheet.getRow(1)
    head.height = 26
    head.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF48684D' } }
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
    })
  }
  const metadata = sheets[0]?.workbookMeta
  if (metadata) {
    const meta = book.addWorksheet('_meta', { state: 'hidden' })
    meta.addRows([Object.keys(metadata), Object.values(metadata)])
  }
  return book.xlsx.writeBuffer()
}

export async function readWorkbook(
  data: ArrayBuffer,
  expectedSheets?: string[],
  metadata?: { expected: Record<string, Cell>; mismatch: Error },
) {
  if (data.byteLength > 5 * 1024 * 1024) throw new Error('حجم فایل اکسل نباید بیش از ۵ مگابایت باشد.')
  const book = await workbook()
  try {
    await book.xlsx.load(data)
  } catch {
    throw new Error('فایل اکسل معتبر نیست. از فایل با پسوند ‎.xlsx استفاده کنید.')
  }
  if (metadata) {
    const meta = book.getWorksheet('_meta')
    const fields = Object.entries(metadata.expected)
    if (
      !meta ||
      meta.rowCount !== 2 ||
      meta.columnCount !== fields.length ||
      fields.some(
        ([key, value], i) => meta.getCell(1, i + 1).value !== key || meta.getCell(2, i + 1).value !== value,
      )
    )
      throw metadata.mismatch
  }
  const extra =
    expectedSheets &&
    book.worksheets.find(
      (sheet) => !(metadata && sheet.name === '_meta') && !expectedSheets.includes(sheet.name),
    )
  if (extra) throw new Error('برگه «' + extra.name + '» با الگوی پروژه سازگار نیست.')
  return (name: string, headers: readonly string[], accept: (cells: string[], row: number) => void) => {
    const sheet = book.getWorksheet(name)
    if (!sheet || sheet.rowCount > 20001 || !sheet.rowCount)
      throw new Error('برگه «' + name + '» یافت نشد یا تعداد ردیف‌ها معتبر نیست.')
    const head = sheet.getRow(1)
    if (head.cellCount !== headers.length || headers.some((h, i) => head.getCell(i + 1).value !== h))
      throw new Error('ستون‌های برگه «' + name + '» با الگو سازگار نیست.')
    sheet.eachRow((row, index) => {
      if (index === 1) return
      try {
        if (row.cellCount > headers.length) throw new Error('ستون اضافی وجود دارد.')
        const cells = headers.map((_, i) => {
          const value = row.getCell(i + 1).value ?? ''
          if (typeof value !== 'string' && typeof value !== 'number')
            throw new Error('فقط متن و عدد مجاز است.')
          return String(value).trim()
        })
        if (cells.some(Boolean)) accept(cells, index)
      } catch (error) {
        throw new Error('برگه «' + name + '»، ردیف ' + fa(index) + ' — ' + (error as Error).message)
      }
    })
  }
}

export function cellNumber(value: string) {
  const normalized = latinDigits(value)
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized) || !Number.isFinite(Number(normalized)))
    throw new Error('مقدار عددی معتبر وارد کنید.')
  return Number(normalized)
}

export function downloadWorkbook(data: ArrayBuffer, filename: string) {
  const url = URL.createObjectURL(
    new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
