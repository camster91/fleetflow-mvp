import { createMocks } from 'node-mocks-http'

jest.mock('@/lib/prisma', () => {
  const prisma: Record<string, unknown> = {
    user: { findUnique: jest.fn(), count: jest.fn(), create: jest.fn(), update: jest.fn() },
    team: { count: jest.fn() },
    teamMember: { findUnique: jest.fn(), count: jest.fn(), updateMany: jest.fn() },
    verificationToken: { findFirst: jest.fn(), deleteMany: jest.fn() },
  }
  prisma.$transaction = jest.fn((fn: (db: unknown) => unknown) => fn(prisma))
  return { prisma }
})
jest.mock('@/lib/rateLimit', () => ({ getClientIP: () => '1.1.1.1', rateLimitMiddleware: jest.fn(async () => true) }))

import handler from '@/pages/api/auth/set-password'
import { prisma } from '@/lib/prisma'
import { verifyPassword } from '@/lib/passwords'

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>
const PASSWORD = 'a good long password'

async function call(body: object) {
  const { req, res } = createMocks({
    method: 'POST',
    headers: { host: 'app.test', origin: 'http://app.test' },
    body: { token: 't', ...body } as never,
  })
  await handler(req as never, res as never)
  return res
}

const pendingMember = (extra = {}) => ({
  id: 'm1',
  teamId: 't1',
  status: 'PENDING',
  invitedAt: new Date(),
  team: { name: 'Fleet' },
  user: { id: 'u1', email: 'new@example.test', password: null },
  ...extra,
})

beforeEach(() => {
  jest.resetAllMocks()
  ;(prisma.$transaction as jest.Mock).mockImplementation((fn) => fn(prisma))
  jest.requireMock('@/lib/rateLimit').rateLimitMiddleware.mockResolvedValue(true)
  db.verificationToken.deleteMany.mockResolvedValue({ count: 1 })
  db.user.findUnique.mockResolvedValue({ id: 'u1', email: 'new@example.test', role: 'viewer' })
  db.team.count.mockResolvedValue(0)
  db.teamMember.count.mockImplementation(async ({ where }) => (typeof where.teamId === 'string' ? 1 : 0))
})
const linkIs = (identifier: string | null) =>
  db.verificationToken.findFirst.mockResolvedValue(identifier && { identifier })

describe('POST /api/auth/set-password', () => {
  it('rejects an unknown or expired link', async () => {
    linkIs(null)
    expect((await call({ password: PASSWORD }))._getStatusCode()).toBe(410)
    expect(db.verificationToken.findFirst.mock.calls[0][0].where.expires.gte).toBeInstanceOf(Date)
  })

  it('creates the first administrator', async () => {
    linkIs('setup')
    db.user.count.mockResolvedValue(0)
    expect((await call({ password: PASSWORD, email: 'Me@Example.test', name: 'Me' }))._getStatusCode()).toBe(200)
    const { data } = db.user.create.mock.calls[0][0]
    expect(data).toMatchObject({ email: 'me@example.test', name: 'Me', role: 'admin' })
    expect(await verifyPassword(PASSWORD, data.password)).toBe(true)
  })

  it('refuses setup once any account exists', async () => {
    linkIs('setup')
    db.user.count.mockResolvedValue(1)
    expect((await call({ password: PASSWORD, email: 'me@example.test' }))._getStatusCode()).toBe(410)
    expect(db.user.create).not.toHaveBeenCalled()
  })

  it('sets an invited person’s password and joins them to the team', async () => {
    linkIs('invite:m1')
    db.teamMember.findUnique.mockResolvedValue(pendingMember())
    expect((await call({ password: PASSWORD, name: 'New' }))._getJSONData()).toEqual({ email: 'new@example.test' })
    expect(db.user.update.mock.calls[0][0]).toMatchObject({ where: { id: 'u1' }, data: { name: 'New' } })
    expect(db.teamMember.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'm1', status: 'PENDING' } })
    )
  })

  it('describes a link without using it up', async () => {
    linkIs('invite:m1')
    db.teamMember.findUnique.mockResolvedValue(pendingMember())
    expect((await call({}))._getJSONData()).toEqual({ kind: 'invite', email: 'new@example.test', teamName: 'Fleet' })
    expect(db.verificationToken.deleteMany).not.toHaveBeenCalled()
  })

  it.each([
    ['revoked', null],
    ['already accepted', pendingMember({ status: 'ACCEPTED' })],
    ['expired', pendingMember({ invitedAt: new Date(0) })],
    ['for someone with a password', pendingMember({ user: { id: 'u1', email: 'x@example.test', password: 'set' } })],
  ])('refuses an invitation that is %s', async (_label, member) => {
    linkIs('invite:m1')
    db.teamMember.findUnique.mockResolvedValue(member)
    expect((await call({ password: PASSWORD }))._getStatusCode()).toBe(410)
    expect(db.user.update).not.toHaveBeenCalled()
  })

  it('resets a password, signing out other devices and clearing a lock', async () => {
    linkIs('reset:u1:t1')
    expect((await call({ password: PASSWORD }))._getStatusCode()).toBe(200)
    expect(db.user.update.mock.calls[0][0].data).toMatchObject({
      tokenVersion: { increment: 1 },
      failedLoginAttempts: 0,
      lockedUntil: null,
    })
  })

  it.each([
    ['belongs to another team', () => db.teamMember.count.mockResolvedValue(1)],
    ['was removed from the team', () => db.teamMember.count.mockResolvedValue(0)],
    ['owns a team', () => db.team.count.mockResolvedValue(1)],
    [
      'is a site administrator',
      () => db.user.findUnique.mockResolvedValue({ id: 'u1', email: 'x@example.test', role: 'admin' }),
    ],
  ])('refuses a team reset when the person %s', async (_label, arrange) => {
    arrange()
    linkIs('reset:u1:t1')
    expect((await call({ password: PASSWORD }))._getStatusCode()).toBe(410)
    expect(db.user.update).not.toHaveBeenCalled()
  })

  it('works only once when two people race', async () => {
    linkIs('reset:u1')
    db.verificationToken.deleteMany.mockResolvedValue({ count: 0 })
    expect((await call({ password: PASSWORD }))._getStatusCode()).toBe(410)
    expect(db.user.update).not.toHaveBeenCalled()
  })

  it('rejects a short password', async () => {
    expect((await call({ password: 'short' }))._getStatusCode()).toBe(400)
  })
})
