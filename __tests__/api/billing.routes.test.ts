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
    teamMember: { findMany: jest.fn(async () => []) },
  },
}))

import stripeSettings from '@/pages/api/billing/stripe-settings'
import checkout from '@/pages/api/billing/checkout'
import { requireSession, requireTenantContext } from '@/lib/apiAuth'
import { prisma } from '@/lib/prisma'
import { decryptSecret, encryptSecret } from '@/lib/cryptoSecrets'

const db = prisma as unknown as {
  platformSetting: { findUnique: jest.Mock; upsert: jest.Mock }
  subscription: { findUnique: jest.Mock }
  user: { findUnique: jest.Mock }
  teamMember: { findMany: jest.Mock }
}

const PLAN = { monthlyPrice: '29', includedDrivers: '3', extraDriverPrice: '9' }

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
          webhookId: 'we_1',
          monthlyPriceCents: 2900,
          includedDrivers: 3,
          extraDriverCents: 900,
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
      monthlyPrice: '29.00',
      includedDrivers: '3',
      extraDriverPrice: '9.00',
      price: '$29 USD/month with 3 drivers, plus $9 for each extra driver',
      billingOn: true,
    })
  })

  it.each([
    [{ stripeSecretKey: 'pk_live_123' }, 'stripeSecretKey'],
    [{ ...PLAN, monthlyPrice: 'twenty' }, 'monthlyPrice'],
    [{ ...PLAN, monthlyPrice: '0.10' }, 'monthlyPrice'],
    // A blank box used to save quietly and leave billing off.
    [{ ...PLAN, stripeSecretKey: 'sk_live_abc', monthlyPrice: '' }, 'monthlyPrice'],
    [{ ...PLAN, includedDrivers: '' }, 'includedDrivers'],
    [{ ...PLAN, includedDrivers: '0' }, 'includedDrivers'],
    [{ ...PLAN, extraDriverPrice: '' }, 'extraDriverPrice'],
    [PLAN, 'stripeSecretKey'],
  ])('says which field is wrong: %o', async (body, field) => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    const res = await call(stripeSettings, 'PUT', body)
    expect(res._getStatusCode()).toBe(400)
    const data = res._getJSONData() as { field?: string }
    expect(data.field).toBe(field)
    expect(db.platformSetting.upsert).not.toHaveBeenCalled()
  })

  /** Stripe's side: answers every call and remembers it as "METHOD /path". */
  function stripe({ fail, account = 1 }: { fail?: string; account?: number } = {}) {
    const calls: string[] = []
    global.fetch = jest.fn(async (url: string, init: { method: string }) => {
      const path = url.replace('https://api.stripe.com/v1', '')
      calls.push(`${init.method} ${path}`)
      const ok = path !== fail
      const id = path.split('/').pop()
      return {
        ok,
        json: async () => (ok ? { id: `${id}_${account}`, secret: 'whsec_new' } : { error: { message: 'No.' } }),
      }
    }) as unknown as typeof fetch
    return calls
  }
  const savedSettings = () => JSON.parse(decryptSecret(db.platformSetting.upsert.mock.calls[0][0].create.envelope))

  it('turns billing on from one key and a price: Stopline makes the rest in Stripe', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    const calls = stripe()
    const res = await call(stripeSettings, 'PUT', { stripeSecretKey: 'sk_test_abc123', ...PLAN })
    expect(res._getStatusCode()).toBe(200)
    expect(calls).toEqual([
      'POST /products',
      'POST /prices',
      'POST /billing_portal/configurations',
      'POST /webhook_endpoints',
    ])
    expect(savedSettings()).toMatchObject({
      webhookSecret: 'whsec_new',
      webhookId: 'webhook_endpoints_1',
      portalConfigurationId: 'configurations_1',
    })
  })

  it('keeps the webhook for a new price, and swaps it for a new key', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    stripe()
    await call(stripeSettings, 'PUT', { stripeSecretKey: 'sk_test_abc123', ...PLAN })
    db.platformSetting.findUnique.mockResolvedValue(db.platformSetting.upsert.mock.calls[0][0].create)

    let calls = stripe()
    await call(stripeSettings, 'PUT', { ...PLAN, monthlyPrice: '39' })
    expect(calls).toEqual(['POST /prices'])

    calls = stripe({ account: 2 })
    await call(stripeSettings, 'PUT', { stripeSecretKey: 'sk_test_other', ...PLAN })
    expect(calls.slice(-2)).toEqual(['POST /webhook_endpoints', 'DELETE /webhook_endpoints/webhook_endpoints_1'])
  })

  it('saves nothing when Stripe refuses the key', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    stripe({ fail: '/webhook_endpoints' })
    const res = await call(stripeSettings, 'PUT', { stripeSecretKey: 'sk_test_abc123', ...PLAN })
    expect(res._getStatusCode()).toBe(400)
    expect(db.platformSetting.upsert).not.toHaveBeenCalled()
  })

  it('removes the webhook when billing is turned off, even if Stripe is down', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    db.platformSetting.findUnique.mockResolvedValue({
      key: 'billing',
      envelope: encryptSecret(JSON.stringify({ stripeSecretKey: 'sk_test_abc', webhookId: 'we_1' })),
    })
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    const calls = stripe({ fail: '/webhook_endpoints/we_1' })
    expect((await call(stripeSettings, 'DELETE'))._getStatusCode()).toBe(200)
    expect(calls).toEqual(['DELETE /webhook_endpoints/we_1'])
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

  it('opens Stripe with the number of drivers on the team', async () => {
    ;(requireTenantContext as jest.Mock).mockResolvedValue({
      session: { user: { id: 'owner-1' } },
      tenant: { ownerId: 'owner-1', teamId: 't1', role: 'OWNER' },
    })
    db.user.findUnique.mockResolvedValue({ role: 'fleet_manager', email: 'owner@example.com' })
    db.platformSetting.findUnique.mockResolvedValue({
      envelope: encryptSecret(
        JSON.stringify({ stripeSecretKey: 'sk_test_abc', webhookSecret: 'whsec_1', stripePriceId: 'price_1' })
      ),
    })
    db.subscription.findUnique.mockResolvedValue({ status: 'TRIAL', trialEndsAt: null })
    db.teamMember.findMany.mockResolvedValue([{ userId: 'd1' }, { userId: 'd2' }, { userId: 'd3' }, { userId: 'd4' }])
    let sent = new URLSearchParams()
    global.fetch = jest.fn(async (_url: string, init: { body: string }) => {
      sent = new URLSearchParams(init.body)
      return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/c/1' }) }
    }) as unknown as typeof fetch
    expect((await call(checkout, 'POST'))._getStatusCode()).toBe(200)
    expect(sent.get('line_items[0][price]')).toBe('price_1')
    expect(sent.get('line_items[0][quantity]')).toBe('4')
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
