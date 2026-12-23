import { createMocks } from 'node-mocks-http'

jest.mock('@/lib/prisma', () => ({
  prisma: { teamMember: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() } },
}))
jest.mock('@/lib/auth', () => ({ getServerSession: jest.fn() }))
jest.mock('@/lib/apiAuth', () => ({ assertSameOrigin: () => true, TEAM_INVITE_TTL_MS: 1000 }))
jest.mock('@/lib/passwordLinks', () => ({
  createInviteLink: jest.fn(async () => '/invite'),
  createPasswordLink: jest.fn(async () => '/reset'),
  teamControlsAccount: jest.fn(async () => true),
}))

import handler from '@/pages/api/team/member-link'
import { getServerSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { createPasswordLink, teamControlsAccount } from '@/lib/passwordLinks'

const findUnique = prisma.teamMember.findUnique as jest.Mock
const findFirst = prisma.teamMember.findFirst as jest.Mock

async function call(userId: string | null, member: object = {}, body: object = {}) {
  ;(getServerSession as jest.Mock).mockResolvedValue(userId && { user: { id: userId } })
  findUnique.mockResolvedValue({
    id: 'm1',
    teamId: 't1',
    userId: 'u1',
    role: 'DRIVER',
    status: 'ACCEPTED',
    inviteeEmail: 'd@example.test',
    team: { ownerId: 'owner' },
    ...member,
  })
  const { req, res } = createMocks({ method: 'POST', body: { memberId: 'm1', ...body } })
  await handler(req as never, res as never)
  return res
}

beforeEach(() => jest.clearAllMocks())

describe('POST /api/team/member-link', () => {
  it('requires a session', async () => expect((await call(null))._getStatusCode()).toBe(401))

  it('gives the owner a reset link for a member, or an invite link while pending', async () => {
    expect((await call('owner'))._getJSONData()).toMatchObject({ kind: 'reset', path: '/reset' })
    expect(createPasswordLink).toHaveBeenCalledWith('reset:u1:t1', expect.any(Number))
    expect((await call('owner', { status: 'PENDING' }))._getJSONData()).toMatchObject({
      kind: 'invite',
      path: '/invite',
    })
  })

  it('never gives an AI app a password reset link', async () => {
    expect((await call('owner', {}, { inviteOnly: true }))._getStatusCode()).toBe(400)
    expect(createPasswordLink).not.toHaveBeenCalled()
    const invite = await call('owner', { status: 'PENDING' }, { inviteOnly: true })
    expect(invite._getJSONData()).toMatchObject({ kind: 'invite' })
  })

  it('refuses people who do not run the team', async () => {
    findFirst.mockResolvedValue(null)
    expect((await call('stranger'))._getStatusCode()).toBe(403)
  })

  it('lets an admin help a driver but not another admin', async () => {
    findFirst.mockResolvedValue({ id: 'admin-membership' })
    expect((await call('admin'))._getStatusCode()).toBe(200)
    expect((await call('admin', { role: 'ADMIN' }))._getStatusCode()).toBe(403)
    expect((await call('admin', { role: 'ADMIN', status: 'PENDING' }))._getStatusCode()).toBe(403)
  })

  it('refuses when the account reaches beyond this team', async () => {
    ;(teamControlsAccount as jest.Mock).mockResolvedValueOnce(false)
    expect((await call('owner'))._getStatusCode()).toBe(403)
    expect(createPasswordLink).not.toHaveBeenCalled()
  })
})
