import { createMocks } from 'node-mocks-http'

const mockTx = { team: { create: jest.fn() }, auditLog: { create: jest.fn() }, subscription: { create: jest.fn() } }
jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn(), create: jest.fn() },
    $transaction: jest.fn((fn: (client: unknown) => unknown) => fn(mockTx)),
  },
}))
jest.mock('@/lib/rateLimit', () => ({ getClientIP: () => '1.1.1.1', rateLimitMiddleware: jest.fn(async () => true) }))

import handler from '@/pages/api/auth/signup'
import { prisma } from '@/lib/prisma'
import { verifyPassword } from '@/lib/passwords'
import { rateLimitMiddleware } from '@/lib/rateLimit'

const findUnique = prisma.user.findUnique as jest.Mock
const createUser = prisma.user.create as jest.Mock
const SAME_ORIGIN = { host: 'app.test', origin: 'http://app.test' }
const FORM = { name: 'Pat Lee', email: ' Pat@Example.test ', password: 'a good long password', company: 'Northside' }

async function call(body: object, headers: Record<string, string> = SAME_ORIGIN, method = 'POST') {
  const { req, res } = createMocks({ method: method as never, headers, body: body as never })
  await handler(req as never, res as never)
  return res
}

beforeEach(() => {
  jest.clearAllMocks()
  findUnique.mockResolvedValue(null)
  createUser.mockImplementation(async ({ data }: { data: { email: string; name: string } }) => ({
    id: 'u1',
    email: data.email,
    name: data.name,
    role: 'fleet_manager',
    tokenVersion: 0,
  }))
  mockTx.team.create.mockResolvedValue({ id: 'team-1' })
})

describe('POST /api/auth/signup', () => {
  it('makes the account and its workspace with the person as owner, and signs them in', async () => {
    const res = await call(FORM)
    expect(res._getStatusCode()).toBe(201)

    const { data } = createUser.mock.calls[0][0]
    expect(data).toMatchObject({ email: 'pat@example.test', name: 'Pat Lee', company: 'Northside' })
    expect(await verifyPassword(FORM.password, data.password)).toBe(true)
    expect(mockTx.team.create).toHaveBeenCalledWith({
      data: { name: 'Northside', ownerId: 'u1' },
      select: { id: true },
    })
    // The 14-day free trial starts at sign-up.
    const trial = mockTx.subscription.create.mock.calls[0][0].data
    expect(trial).toMatchObject({ userId: 'u1', status: 'TRIAL' })
    const days = (trial.trialEndsAt.getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(13.9)
    expect(days).toBeLessThanOrEqual(14)
    expect(String(res.getHeader('Set-Cookie'))).toMatch(/token=.*HttpOnly/)
  })

  it('refuses an email that already has an account, including an invited teammate', async () => {
    findUnique.mockResolvedValue({ id: 'invited' })
    const res = await call(FORM)
    expect(res._getStatusCode()).toBe(409)
    expect(createUser).not.toHaveBeenCalled()
    expect(res.getHeader('Set-Cookie')).toBeUndefined()
  })

  it('answers a sign-up that lost a race for the same email as taken', async () => {
    createUser.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }))
    const res = await call(FORM)
    expect(res._getStatusCode()).toBe(409)
    expect(mockTx.team.create).not.toHaveBeenCalled()
  })

  it('still signs the person in when the workspace could not be made', async () => {
    mockTx.team.create.mockRejectedValue(new Error('D1 hiccup'))
    const res = await call(FORM)
    expect(res._getStatusCode()).toBe(201)
    expect(String(res.getHeader('Set-Cookie'))).toMatch(/token=/)
  })

  it.each([
    ['name', { name: ' ' }],
    ['email', { email: 'not-an-email' }],
    ['password', { password: 'short' }],
    ['company', { company: 'x' }],
  ])('says which field is wrong: %s', async (field, change) => {
    const res = await call({ ...FORM, ...change })
    expect(res._getStatusCode()).toBe(400)
    expect(JSON.parse(res._getData()).field).toBe(field)
    expect(createUser).not.toHaveBeenCalled()
  })

  it('is rate limited per address', async () => {
    ;(rateLimitMiddleware as jest.Mock).mockImplementationOnce(
      async (_req: unknown, res: { status: (code: number) => { json: (body: object) => void } }) => {
        res.status(429).json({ error: 'Too many requests' })
        return false
      }
    )
    const res = await call(FORM)
    expect(res._getStatusCode()).toBe(429)
    expect(rateLimitMiddleware).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'register', '1.1.1.1')
    expect(createUser).not.toHaveBeenCalled()
  })

  it('rejects cross-site requests and other methods', async () => {
    expect((await call(FORM, { host: 'app.test', origin: 'https://evil.test' }))._getStatusCode()).toBe(403)
    expect((await call(FORM, SAME_ORIGIN, 'GET'))._getStatusCode()).toBe(405)
    expect(createUser).not.toHaveBeenCalled()
  })
})
