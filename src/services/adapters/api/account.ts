import type { AccessTokenResponse } from '../../../types/api'
import type { Role, User } from '../../../types/rbac'
import type { AuthResult } from '../../auth'
import type { CredentialsHandoff } from '../../access'
import type { Snapshot } from '../../../types/backup'
import { apiClient } from '../../apiClient'
import type { ApiAdapter } from '../contract'
import { get, pathFor, send } from './transport'

type PublicUser = Omit<User, 'passwordHash' | 'passwordSalt'>
type Session = Omit<AuthResult, 'user'> & { user: PublicUser }
type Summary = Omit<CredentialsHandoff, 'password'>
type SnapshotInfo = Omit<Snapshot, 'data'>

export async function currentSession() {
  const session = await get<Session>('me')
  if (
    !session?.userId ||
    session.userId !== session.user?.id ||
    session.user.isActive === false ||
    !session.user.roleIds.includes(session.role)
  )
    throw new Error('نشست کاربری معتبر نیست.')
  return session
}

export const account = {
  async login(identity, password, remember = true) {
    const result = await apiClient.post<AccessTokenResponse>(
      pathFor('login'),
      { identity, password, remember },
      { auth: false },
    )
    if (!result?.accessToken?.trim()) throw new Error('پاسخ ورود به سامانه معتبر نیست.')
    apiClient.setAccessToken(result.accessToken)
    try {
      return await currentSession()
    } catch (error) {
      apiClient.setAccessToken(null)
      throw error
    }
  },
  async logout() {
    apiClient.setAccessToken(null)
    await apiClient.post(pathFor('logout'), undefined, { auth: false })
  },
  async requestPasswordReset(identity) {
    const result = await apiClient.post<{ message: string }>(
      pathFor('requestPasswordReset'),
      { identity },
      { auth: false },
    )
    return result.message
  },
  changePassword(_userId, currentPassword, newPassword) {
    return send<PublicUser>('changePassword', {}, { currentPassword, newPassword })
  },
  listSessions: () => get<Awaited<ReturnType<ApiAdapter['listSessions']>>>('listSessions'),
  updateProfile: (_actor, fields) => send<void>('updateProfile', {}, fields),
  updatePreferences: (_actor, value) => send<void>('updatePreferences', {}, value),
  updatePresence: ({ projectId }, status) => send<void>('updatePresence', { projectId }, { status }),
  async createUser(_actor, input) {
    const summary = await send<Summary>('createUser', {}, input)
    return { ...summary, password: input.password }
  },
  async resetUserPassword(_actor, userId, newPassword, mustChangePassword = true) {
    const summary = await send<Summary>('resetUserPassword', { userId }, { newPassword, mustChangePassword })
    return { ...summary, password: newPassword }
  },
  setUserActive: (_actor, userId, isActive) => send<PublicUser>('setUserActive', { userId }, { isActive }),
  createRole: (_actor, name) => send<Role>('createRole', {}, { name }),
  saveRole: (_actor, role) => send<Role>('saveRole', { roleId: role.id }, role),
  deleteRole: (_actor, roleId) => send<void>('deleteRole', { roleId }),
  updateAssignments: (_actor, userId, projectId, roleIds) =>
    send<void>('updateAssignments', { projectId, userId }, { roleIds }),
  setModuleEnabled: (_actor, moduleId, enabled) => send<void>('setModuleEnabled', { moduleId }, { enabled }),
} satisfies Partial<ApiAdapter>

function snapshot(info: SnapshotInfo): Snapshot {
  return { ...info, data: {} }
}

function validateBackup(json: string): unknown {
  try {
    return JSON.parse(json, (key, item) => {
      if (['passwordHash', 'passwordSalt', 'password', 'accessToken', 'refreshToken'].includes(key))
        throw new Error()
      return item
    })
  } catch {
    throw new Error('فایل پشتیبان معتبر نیست یا شامل اطلاعات محرمانه است.')
  }
}

export const backup = {
  async listSnapshots() {
    return (await get<SnapshotInfo[]>('listSnapshots')).map(snapshot)
  },
  async createSnapshot(_actor, domains) {
    return snapshot(await send<SnapshotInfo>('createSnapshot', {}, { domains }))
  },
  async exportSnapshot(_actor, { id }) {
    const json = JSON.stringify(await apiClient.get(pathFor('exportSnapshot', { id })))
    validateBackup(json)
    return json
  },
  async importSnapshot(_actor, json) {
    const value = validateBackup(json)
    const info = await apiClient.post<SnapshotInfo>(pathFor('importSnapshot'), value)
    return snapshot(info)
  },
  restoreSnapshot: (_actor, { id }, domains) => send<void>('restoreSnapshot', { id }, { domains }),
} satisfies Partial<ApiAdapter>
