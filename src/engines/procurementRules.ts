  import { Decimal } from 'decimal.js'
import { j2d } from 'jalaali-js'
import type { JalaliDate } from '../types/project'
import type { PurchaseRequest, PurchaseSource, WarehouseTransaction } from '../types/warehouse'
import { anchor } from './projectWizard'

export const stages = [
  {value:'requested',label:'درخواست جدید / بررسی', short:'در انتظار تأیید', tone:'warning'},
  {value:'referred',label:'در حال استعلام و خرید', short:'در حال خرید', tone:'gold'},
  {value:'sent',label:'خریداری شده / در راه کارگاه', short:'در راه کارگاه', tone:'primary'},
  {value:'received',label:'تحویل شده به انبار', short:'تحویل شده', tone:'success'},
] as const
export const sourceLabels: Record<PurchaseSource,string> = {
  schedule:'هشدار زمان‌بندی',stock:'کمبود موجودی',manual:'ثبت دستی'
}
export function stageOf(request: PurchaseRequest) {
  return stages.find(s=>s.value===request.status)!
}
export function requireStage<S extends PurchaseRequest['status']>(request:PurchaseRequest, stage:S): asserts request is Extract<PurchaseRequest,{status:S}> {
  if(request.status!==stage) throw new Error('مرحله درخواست تغییر کرده است یا این عملیات مجاز نیست.')
}

export function purchaseDate(date:string) {
  try {
    return anchor(date.trim()).offset(0)
  } catch {
    throw new Error('تاریخ شمسی معتبر وارد کنید. نمونه ۱۴۰۵/۰۱/۲۶')
  }
}
function day(date:JalaliDate) {
  return j2d(...date.split('/').map(Number) as [number,number,number])
}

export function purchaseRisk(request:PurchaseRequest,today:JalaliDate,start?:JalaliDate) {
  if(request.status==='received') return ''
  const expected='expectedDelivery' in request && request.expectedDelivery
  const due = request.requiredBy
  const deadline=Math.min(start ? day(start) : Infinity, due ? day(due) : Infinity)
  if(start && (day(start)<=day(today) || (expected && day(expected)>day(start)))) return 'مانع اجرا'
  if(deadline<day(today) || (expected && day(expected)>deadline)) return 'تأخیر'
  return request.priority==='urgent' || deadline-day(today)<3 ? 'فوری' : ''
}

export function estimateCost(quantity:number, unitPrice:number) {
  if(!Number.isSafeInteger(unitPrice) || unitPrice<0) throw new Error('قیمت واحد باید به ریال و عدد صحیح باشد.')
  const total = new Decimal(quantity).mul(unitPrice).round().toNumber()
  if(!Number.isSafeInteger(total)) throw new Error('مبلغ خارج از محدوده مجاز است.')
  return total
}

export function serial(prefix:string, index:number) {
  return prefix+'-'+String(index).padStart(3,'0')
}
export function migrateWarehouse(data:{purchases:PurchaseRequest[],transactions:WarehouseTransaction[]}) {
  data.purchases.forEach((p,i)=>{
    p.code ??= serial('PR',i+1)
    p.source ??= 'manual'
    p.priority ??= 'normal'
  })
  data.transactions.forEach((t,i)=>{ t.documentNumber ??= serial(t.type,i+1) })
}
