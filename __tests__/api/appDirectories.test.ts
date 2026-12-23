import { createMocks } from 'node-mocks-http'
import type { NextApiHandler, NextApiRequest } from 'next'

jest.mock('@/lib/apiAuth', () => ({ requireSession: jest.fn(), assertSameOrigin: jest.fn(() => true) }))
jest.mock('@/lib/rateLimit', () => ({ rateLimitMiddleware: jest.fn(async () => true) }))
jest.mock('@/lib/prisma', () => {
  let made = 0
  const create = () => jest.fn(async (_args: { data: Record<string, unknown> }) => ({ id: `id-${++made}` }))
  const prisma = {
    platformSetting: { findUnique: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
    user: { findUnique: jest.fn(), create: create(), deleteMany: jest.fn() },
    team: { create: create() },
    teamMember: { create: create() },
    subscription: { create: create() },
    vehicle: { create: create() },
    maintenanceTask: { create: create() },
    client: { create: create() },
    delivery: { create: create() },
    deliveryEvent: { create: create() },
  }
  return { prisma: { ...prisma, $transaction: (writes: (db: typeof prisma) => unknown) => writes(prisma) } }
})

import settings from '@/pages/api/settings/app-directories'
import challenge from '@/pages/api/openai-challenge'
import { requireSession } from '@/lib/apiAuth'
import { getUserFromRequest, signToken } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { encryptSecret } from '@/lib/cryptoSecrets'
import { verifyPassword } from '@/lib/passwords'
import { REVIEW_DAYS, reviewAccountExpiry } from '@/lib/reviewAccount'

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>

async function call(handler: NextApiHandler, method: string, body?: object) {
  const { req, res } = createMocks({ method: method as never, body: body as never })
  await handler(req as never, res as never)
  return res
}

/** Platform settings kept in memory, so what is saved can be read back. */
let store: Map<string, { key: string; envelope: string }>

beforeEach(() => {
  jest.clearAllMocks()
  store = new Map()
  db.platformSetting.findUnique.mockImplementation(async ({ where }) => store.get(where.key) ?? null)
  db.platformSetting.upsert.mockImplementation(async ({ create }) => store.set(create.key, create))
  db.platformSetting.deleteMany.mockImplementation(async ({ where }) => store.delete(where.key))
  ;(requireSession as jest.Mock).mockResolvedValue({ user: { id: 'cameron' } })
  db.user.findUnique.mockResolvedValue({ role: 'admin' })
})

describe('/api/settings/app-directories', () => {
  it.each(['GET', 'POST', 'PUT', 'DELETE'])('%s is only for the platform owner', async (method) => {
    db.user.findUnique.mockResolvedValue({ role: 'fleet_manager' })
    expect((await call(settings, method, { openAiCode: 'abcdefgh1234' }))._getStatusCode()).toBe(403)
    expect(store.size).toBe(0)
    expect(db.user.create).not.toHaveBeenCalled()
    expect(db.user.deleteMany).not.toHaveBeenCalled()
  })

  it('makes a sample business with its own data and shows the password once', async () => {
    const res = await call(settings, 'POST')
    expect(res._getStatusCode()).toBe(201)
    const { password, reviewer } = res._getJSONData()
    expect(password.length).toBeGreaterThanOrEqual(20)
    expect(reviewer.email).toBe('reviewer@review.invalid')

    const owner = db.user.create.mock.calls[0][0].data
    expect(owner.role).toBeUndefined() // never the platform owner's role
    expect(await verifyPassword(password, owner.password)).toBe(true)

    // Everything belongs to the sample owner and team, never to whoever pressed the button.
    const { ownerId, teamId } = db.delivery.create.mock.calls[0][0].data
    expect(ownerId).not.toBe('cameron')
    for (const model of ['vehicle', 'client', 'delivery', 'maintenanceTask'])
      for (const [{ data }] of db[model].create.mock.calls) expect(data).toMatchObject({ ownerId, teamId })
    expect(db.delivery.create).toHaveBeenCalledTimes(4)

    const later = await call(settings, 'GET')
    expect(later._getJSONData().reviewer).toEqual(reviewer)
    expect(later._getData()).not.toContain(password)
  })

  it('starts over when made again, and only ever deletes sample accounts', async () => {
    await call(settings, 'POST')
    await call(settings, 'POST')
    await call(settings, 'DELETE')
    expect(db.user.deleteMany.mock.calls).toEqual(
      Array.from({ length: 3 }, () => [{ where: { email: { endsWith: '@review.invalid' } } }])
    )
    expect(await reviewAccountExpiry()).toBeNull()
  })

  it('stops working after 90 days', async () => {
    await call(settings, 'POST')
    const day = 86_400_000
    expect(await reviewAccountExpiry(new Date(Date.now() + (REVIEW_DAYS - 1) * day))).not.toBeNull()
    expect(await reviewAccountExpiry(new Date(Date.now() + (REVIEW_DAYS + 1) * day))).toBeNull()
  })

  it('ends open sessions and AI connections on its last day too', async () => {
    await call(settings, 'POST')
    const token = await signToken({ sub: 'r1', email: 'reviewer@review.invalid', name: null, role: 'owner' }, '365d')
    const signedIn = () => getUserFromRequest({ headers: { cookie: `token=${token}` } } as NextApiRequest)
    db.user.findUnique.mockResolvedValue({ email: 'reviewer@review.invalid', tokenVersion: 0 })
    expect((await signedIn())?.user.id).toBe('r1')

    jest.useFakeTimers({ now: Date.now() + (REVIEW_DAYS + 1) * 86_400_000, advanceTimers: true })
    expect(await signedIn()).toBeNull()
    db.user.findUnique.mockResolvedValue({ email: 'someone@example.com', tokenVersion: 0 })
    expect((await signedIn())?.user.id).toBe('r1') // everyone else stays signed in
    jest.useRealTimers()
  })
})

describe('/.well-known/openai-apps-challenge', () => {
  it('is not found until a code is saved, then shows just the code', async () => {
    expect((await call(challenge, 'GET'))._getStatusCode()).toBe(404)
    expect((await call(settings, 'PUT', { openAiCode: ' code-123_ABC ' }))._getStatusCode()).toBe(200)
    const res = await call(challenge, 'GET')
    expect(res._getData()).toBe('code-123_ABC')
    expect(res.getHeader('Content-Type')).toMatch(/^text\/plain/)

    await call(settings, 'PUT', { openAiCode: '' })
    expect((await call(challenge, 'GET'))._getStatusCode()).toBe(404)
  })

  it('refuses anything that is not a code', async () => {
    const res = await call(settings, 'PUT', { openAiCode: '<script>alert(1)</script>' })
    expect(res._getStatusCode()).toBe(400)
  })

  it('treats an unreadable saved code as none', async () => {
    store.set('openai-domain-code', { key: 'openai-domain-code', envelope: `${encryptSecret('x').slice(0, -4)}AAAA` })
    expect((await call(challenge, 'GET'))._getStatusCode()).toBe(404)
  })
})
