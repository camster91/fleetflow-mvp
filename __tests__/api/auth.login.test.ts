import { createMocks } from 'node-mocks-http'

jest.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: jest.fn(), updateMany: jest.fn() } } }))
jest.mock('@/lib/reviewAccount', () => ({
  isReviewEmail: (email: string) => email.endsWith('@review.invalid'),
  reviewAccountExpiry: jest.fn(),
}))
jest.mock('@/lib/rateLimit', () => ({ getClientIP: () => '1.1.1.1', rateLimitMiddleware: jest.fn(async () => true) }))

import handler from '@/pages/api/auth/login'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/passwords'
import { rateLimitMiddleware } from '@/lib/rateLimit'
import { reviewAccountExpiry } from '@/lib/reviewAccount'

const findUnique = prisma.user.findUnique as jest.Mock
const updateMany = prisma.user.updateMany as jest.Mock
const PASSWORD = 'a good long password'
let hash: string

const user = (extra = {}) => ({
  id: 'u1',
  email: 'a@example.test',
  name: 'A',
  role: 'viewer',
  password: hash,
  tokenVersion: 0,
  failedLoginAttempts: 0,
  lockedUntil: null,
  twoFactorEnabled: false,
  twoFactorSecret: null,
  ...extra,
})

async function call(body: object, headers: Record<string, string> = { host: 'app.test', origin: 'http://app.test' }) {
  const { req, res } = createMocks({ method: 'POST', headers, body: body as never })
  await handler(req as never, res as never)
  return res
}
const login = (password: unknown = PASSWORD) => call({ email: ' A@example.test ', password })

beforeAll(async () => {
  hash = await hashPassword(PASSWORD)
})
beforeEach(() => {
  jest.clearAllMocks()
  updateMany.mockResolvedValue({ count: 1 })
})

describe('POST /api/auth/login', () => {
  it('signs in with the right password', async () => {
    findUnique.mockResolvedValue(user())
    const res = await login()
    expect(res._getStatusCode()).toBe(200)
    expect(findUnique).toHaveBeenCalledWith({ where: { email: 'a@example.test' } })
    expect(String(res.getHeader('Set-Cookie'))).toMatch(/token=.*HttpOnly/)
  })

  it('stops the reviewers’ sample account once it has expired', async () => {
    findUnique.mockResolvedValue(user({ email: 'reviewer@review.invalid' }))
    const signIn = () => call({ email: 'reviewer@review.invalid', password: PASSWORD })
    ;(reviewAccountExpiry as jest.Mock).mockResolvedValueOnce(new Date(Date.now() + 1000))
    expect((await signIn())._getStatusCode()).toBe(200)
    ;(reviewAccountExpiry as jest.Mock).mockResolvedValueOnce(null)
    expect((await signIn())._getStatusCode()).toBe(401)
  })

  it('counts a wrong password and gives no cookie', async () => {
    findUnique.mockResolvedValue(user())
    const res = await login('not the password')
    expect(res._getStatusCode()).toBe(401)
    expect(res.getHeader('Set-Cookie')).toBeUndefined()
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { failedLoginAttempts: { increment: 1 } },
    })
  })

  it('answers the same for unknown, locked, wrong and password-less accounts', async () => {
    const bodies = new Set<string>()
    for (const [found, password] of [
      [null, PASSWORD],
      [user({ lockedUntil: new Date(Date.now() + 60_000) }), PASSWORD],
      [user(), 'not the password'],
      [user({ password: null }), PASSWORD],
    ] as const) {
      findUnique.mockResolvedValue(found)
      const res = await login(password)
      expect(res._getStatusCode()).toBe(401)
      bodies.add(res._getData())
    }
    expect(bodies.size).toBe(1)
  })

  it('asks for the second factor without signing in or clearing failures', async () => {
    findUnique.mockResolvedValue(user({ twoFactorEnabled: true, twoFactorSecret: 'x' }))
    const res = await login()
    expect(res._getJSONData()).toEqual({ requiresTwoFactor: true })
    expect(String(res.getHeader('Set-Cookie'))).toContain('two_factor_challenge=')
    expect(updateMany).not.toHaveBeenCalled()
  })

  it('refuses when a lock lands during sign-in', async () => {
    findUnique.mockResolvedValue(user())
    updateMany.mockResolvedValue({ count: 0 })
    expect((await login())._getStatusCode()).toBe(401)
  })

  it.each([[undefined], [''], [{ contains: 'a' }], ['x'.repeat(129)]])(
    'rejects a malformed password %p',
    async (value) => {
      expect((await call({ email: 'a@example.test', password: value }))._getStatusCode()).toBe(400)
      expect(findUnique).not.toHaveBeenCalled()
    }
  )

  it('rejects other sites and stops when rate limited', async () => {
    expect((await call({}, { host: 'app.test', origin: 'https://evil.test' }))._getStatusCode()).toBe(403)
    ;(rateLimitMiddleware as jest.Mock).mockResolvedValueOnce(false)
    await login()
    expect(findUnique).not.toHaveBeenCalled()
  })
})
