import { createMocks } from 'node-mocks-http'
import type { NextApiRequest, NextApiResponse } from 'next'

jest.mock('@/lib/apiAuth', () => ({
  requireSession: jest.fn(),
  requireTenantContext: jest.fn(),
  assertSameOrigin: jest.fn(() => true),
}))
jest.mock('@/lib/rateLimit', () => ({ rateLimitMiddleware: jest.fn(async () => true) }))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    platformSetting: { findUnique: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
    subscription: { findUnique: jest.fn(), create: jest.fn() },
    user: { findUnique: jest.fn() },
  },
}))

import stripeSettings from '@/pages/api/billing/stripe-settings'
import checkout from '@/pages/api/billing/checkout'
import { requireSession, requireTenantContext } from '@/lib/apiAuth'
import { prisma } from '@/lib/prisma'
import { encryptSecret } from '@/lib/cryptoSecrets'

const db = prisma as unknown as {
  platformSetting: { findUnique: jest.Mock; upsert: jest.Mock }
  subscription: { findUnique: jest.Mock }
  user: { findUnique: jest.Mock }
}

async function call(handler: typeof stripeSettings, method: string, body?: object) {
  const { req, res } = createMocks<NextApiRequest, NextApiResponse>({ method: method as never, body: body as never })
  await handler(req, res)
  return res
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(requireSession as jest.Mock).mockResolvedValue({ user: { id: 'u1' } })
  db.platformSetting.findUnique.mockResolvedValue(null)
})

describe('/api/billing/stripe-settings', () => {
  it('is only for the platform owner', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'fleet_manager' })
    const res = await call(stripeSettings, 'GET')
    expect(res._getStatusCode()).toBe(403)
  })

  it('never sends a saved secret back', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    db.platformSetting.findUnique.mockResolvedValue({
      key: 'billing',
      envelope: encryptSecret(
        JSON.stringify({
          stripeSecretKey: 'sk_live_supersecretvalue1234',
          webhookSecret: 'whsec_hidden',
          monthlyPriceCents: 2900,
          currency: 'usd',
          stripePriceId: 'price_1',
        })
      ),
    })
    const res = await call(stripeSettings, 'GET')
    const body = res._getData() as string
    expect(res._getStatusCode()).toBe(200)
    expect(body).not.toContain('supersecret')
    expect(body).not.toContain('whsec_hidden')
    expect(res._getJSONData()).toMatchObject({
      secretKeySet: true,
      secretKeyHint: 'sk_live_…1234',
      webhookSecretSet: true,
      monthlyPrice: '29.00',
      price: '$29 USD/month',
      billingOn: true,
    })
  })

  it.each([
    [{ stripeSecretKey: 'pk_live_123' }, 'stripeSecretKey'],
    [{ webhookSecret: 'abc' }, 'webhookSecret'],
    [{ monthlyPrice: 'twenty' }, 'monthlyPrice'],
    [{ monthlyPrice: '0.10' }, 'monthlyPrice'],
  ])('says which field is wrong: %o', async (body, field) => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    const res = await call(stripeSettings, 'PUT', body)
    expect(res._getStatusCode()).toBe(400)
    const data = res._getJSONData() as { field?: string }
    expect(data.field).toBe(field)
    expect(db.platformSetting.upsert).not.toHaveBeenCalled()
  })

  it('saves keys without a price, leaving billing off', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    const res = await call(stripeSettings, 'PUT', { stripeSecretKey: 'sk_test_abc123', webhookSecret: 'whsec_abc' })
    expect(res._getStatusCode()).toBe(200)
    expect(res._getJSONData()).toMatchObject({ secretKeySet: true, webhookSecretSet: true, billingOn: false })
    expect(db.platformSetting.upsert).toHaveBeenCalled()
  })
})

describe('/api/billing/checkout', () => {
  it('is only for the business owner', async () => {
    ;(requireTenantContext as jest.Mock).mockResolvedValue({
      session: { user: { id: 'd1' } },
      tenant: { ownerId: 'owner-1', teamId: 't1', role: 'DISPATCHER' },
    })
    const res = await call(checkout, 'POST')
    expect(res._getStatusCode()).toBe(403)
  })

  it('has nothing to pay for while billing is off', async () => {
    ;(requireTenantContext as jest.Mock).mockResolvedValue({
      session: { user: { id: 'owner-1' } },
      tenant: { ownerId: 'owner-1', teamId: 't1', role: 'OWNER' },
    })
    db.user.findUnique.mockResolvedValue({ role: 'fleet_manager' })
    const res = await call(checkout, 'POST')
    expect(res._getStatusCode()).toBe(409)
  })
})
