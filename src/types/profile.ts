import type { ProjectPresence, User } from './rbac'
export type PresenceStatus = NonNullable<ProjectPresence['status']>
export const presenceLabels = { online: 'آنلاین', busy: 'در بازدید کارگاه / مشغول', offline: 'آفلاین' }
export const preferenceLabels = {
  critical: 'هشدار تأخیر فعالیت‌های مسیر بحرانی',
  reports: 'درخواست تأیید گزارش روزانه کارگاه',
  variance: 'مغایرت مصرف مصالح',
  weekly: 'خلاصه هفتگی پیشرفت در پیامک',
}
export type Preferences = Record<keyof typeof preferenceLabels, boolean>
export const defaults: Preferences = { critical: true, reports: true, variance: true, weekly: false }
export type ProfileFields = Pick<User, 'fullName' | 'phone' | 'email' | 'avatarUrl' | 'signatureUrl'>
export interface Colleague {
  user: User
  roleName: string
  status: PresenceStatus
  activity: string
  site: boolean
}
