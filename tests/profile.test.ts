import { beforeEach, expect, it } from 'vitest'
import { resetDemoData, inspect } from '../src/services/mockDb'
import {
  directory,
  filterDirectory,
  updatePreferences,
  updatePresence,
  updateProfile,
} from '../src/services/profile'
import { defaults } from '../src/types/profile'
import { projectId } from '../src/services/planning'
const actor = { userId: 'siteSupervisor', role: 'siteSupervisor', projectId } as const
beforeEach(resetDemoData)
it('persists contact, photo, signature, preferences and removal without changing assignments', async () => {
  const image = 'data:image/webp;base64,ZW1ibGVt'
  await updateProfile(actor, {
    fullName: 'کامران مقدم',
    phone: '09991234567',
    email: 'k@example.com',
    avatarUrl: image,
    signatureUrl: image,
  })
  await updatePreferences(actor, { ...defaults, weekly: true })
  const user = () => inspect().users.find((u) => u.id === actor.userId)
  expect(user()).toMatchObject({
    roleIds: ['siteSupervisor'],
    avatarUrl: image,
    signatureUrl: image,
    preferences: { weekly: true },
    phone: '09991234567',
  })
  await updateProfile(actor, { fullName: 'کامران مقدم', avatarUrl: '' })
  expect(user()?.avatarUrl).toBeUndefined()
  expect(user()?.signatureUrl).toBe(image)
  await expect(
    updateProfile(actor, { fullName: 'کاربر', avatarUrl: 'https://example.com/image' }),
  ).rejects.toThrow()
})
it('filters by current project, Persian name, role and team with live busy/online/offline status', async () => {
  await updatePresence(actor, 'busy')
  const get = (id: string) => {
    const { users, roles, members, presence } = inspect()
    members.push({ userId: actor.userId, projectId: 'other', roleIds: [actor.role] })
    return directory(id, users, members, roles, presence)
  }
  expect(get('other')).toHaveLength(1)
  expect(get('other')[0]?.status).toBe('offline')
  expect(filterDirectory(get(projectId), 'سرپرست', 'online')[0]?.status).toBe('busy')
  expect(filterDirectory(get(projectId), 'کاویانی', 'site')).toHaveLength(1)
  expect(filterDirectory(get(projectId), 'کاویانی', 'office')).toHaveLength(0)
  await updatePresence(actor, 'offline')
  expect(filterDirectory(get(projectId), 'سرپرست', 'online')).toHaveLength(0)
  await expect(updatePresence({ ...actor, projectId: 'other' }, 'online')).rejects.toThrow()
})
