export const roleLabels = {
  systemAdmin: 'مدیر سامانه',
  projectManager: 'مدیر پروژه',
  projectControlManager: 'مدیر کنترل پروژه',
  executiveManager: 'مدیر اجرایی',
  siteSupervisor: 'سرپرست کارگاه',
  warehouseKeeper: 'انباردار',
  procurement: 'بازرگانی',
  technicalOffice: 'دفتر فنی',
} as const

export type RoleKey = keyof typeof roleLabels

export interface User {
  id: string
  fullName: string
  phone?: string
  email?: string
  avatarUrl?: string
  signatureUrl?: string
  roleIds: RoleKey[]
}

export type BackupDomain =
  | 'wbs' | 'projects' | 'gantt' | 'dailyReports' | 'warehouse'
  | 'procurement' | 'statements' | 'users' | 'rbac' | 'settings'

export interface Permission {
  id: string
  domain: BackupDomain | 'backup' | 'dashboard' | 'reviews'
  action: 'read' | 'create' | 'update' | 'delete' | 'approve' | 'restore'
}

export interface Role {
  id: RoleKey
  permissionIds: string[]
}

export interface ProjectMember {
  projectId: string
  userId: string
  roleIds: RoleKey[]
}

export interface ProjectPresence {
  projectId: string
  userId: string
  online: boolean
  status?: "online" | "busy" | "offline"
  lastSeenAt: string
}

export interface Approval<R extends RoleKey> {
  role: R
  userId: string
  signedAt: string
  signatureUrl: string
}

export type BackupSelection =
  | { scope: 'full' }
  | { scope: 'selective'; domains: [BackupDomain, ...BackupDomain[]] }

export interface SystemBackupSnapshot {
  id: string
  createdAt: string
  createdBy: string
  selection: BackupSelection
  files: Partial<Record<BackupDomain, { format: 'json' | 'sql'; url: string }>>
}

export interface RestoreRequest {
  snapshotId: string
  selection: BackupSelection
  requestedBy: string
}
