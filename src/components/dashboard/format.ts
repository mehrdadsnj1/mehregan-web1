const ratio = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 })
export const percent = (value: number) => ratio.format(value) + '٪'
