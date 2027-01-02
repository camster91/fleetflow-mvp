import crypto from 'crypto'

jest.mock('@/lib/prisma', () => ({
  prisma: {
    platformSetting: { findUnique: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
    subscription: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), upsert: jest.fn() },
    user: { findUnique: jest.fn() },
    teamMember: { findMany: jest.fn() },
  },
}))

import { prisma } from '@/lib/prisma'
import { encryptSecret } from '@/lib/cryptoSecrets'
import {
  accessFor,
  applyStripeSubscription,
  countDrivers,
  currentBill,
  formatMonthlyPrice,
  getBillingStatus,
  handleStripeEvent,
  newWorkBlockedReason,
  priceLabel,
  syncDriverCount,
  withStripePrice,
  type BillingSettings,
} from '@/lib/billing'
import { formEncode, verifyStripeSignature } from '@/lib/stripe'

const db = prisma as unknown as {
  platformSetting: { findUnique: jest.Mock }
  subscription: { findUnique: jest.Mock; findFirst: jest.Mock; create: jest.Mock; upsert: jest.Mock }
  user: { findUnique: jest.Mock }
  teamMember: { findMany: jest.Mock }
}

const NOW = new Date('2026-12-17T12:00:00Z')
const DAY = 86_400_000
const ON: BillingSettings = {
  stripeSecretKey: 'sk_test_abc',
  webhookSecret: 'whsec_abc',
  monthlyPriceCents: 2900,
  includedDrivers: 3,
  extraDriverCents: 900,
  currency: 'usd',
  stripePriceId: 'price_1',
}

/** This many people joined as drivers. */
const drivers = (count: number) =>
  db.teamMember.findMany.mockResolvedValue(Array.from({ length: count }, (_, i) => ({ userId: `driver-${i}` })))

function saved(settings: BillingSettings | null) {
  db.platformSetting.findUnique.mockResolvedValue(
    settings ? { key: 'billing', envelope: encryptSecret(JSON.stringify(settings)) } : null
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  db.user.findUnique.mockResolvedValue({ id: 'owner-1', role: 'fleet_manager' })
  drivers(0)
})

describe('plan state', () => {
  it('counts trial days and ends the trial on time', () => {
    expect(accessFor({ status: 'TRIAL', trialEndsAt: new Date(NOW.getTime() + 13.5 * DAY) }, NOW)).toEqual({
      state: 'trial',
      trialDaysLeft: 14,
    })
    expect(accessFor({ status: 'TRIAL', trialEndsAt: new Date(NOW.getTime() - 1) }, NOW).state).toBe('ended')
    expect(accessFor({ status: 'TRIAL', trialEndsAt: null }, NOW).state).toBe('ended')
  })

  it('keeps paying and retrying businesses running, and a cancelled one runs out its trial', () => {
    expect(accessFor({ status: 'ACTIVE', trialEndsAt: null }, NOW).state).toBe('active')
    expect(accessFor({ status: 'PAST_DUE', trialEndsAt: null }, NOW).state).toBe('past_due')
    expect(accessFor({ status: 'CANCELLED', trialEndsAt: new Date(NOW.getTime() + DAY) }, NOW).state).toBe('trial')
    expect(accessFor({ status: 'CANCELLED', trialEndsAt: new Date(NOW.getTime() - DAY) }, NOW).state).toBe('ended')
  })

  it('formats the monthly price', () => {
    expect(formatMonthlyPrice(2900, 'usd')).toBe('$29 USD/month')
    expect(formatMonthlyPrice(1999, 'cad')).toBe('$19.99 CAD/month')
    expect(priceLabel(ON)).toBe('$29 USD/month with 3 drivers, plus $9 for each extra driver')
    expect(priceLabel({ ...ON, includedDrivers: 1 })).toContain('with 1 driver, plus')
  })
})

describe('billing status', () => {
  it('is off, and blocks nothing, until the key, webhook secret and price are all saved', async () => {
    saved(null)
    expect((await getBillingStatus('owner-1', NOW)).state).toBe('off')
    saved({ ...ON, webhookSecret: undefined })
    expect((await getBillingStatus('owner-1', NOW)).state).toBe('off')
    expect(await newWorkBlockedReason('owner-1', true)).toBeNull()
    expect(db.subscription.create).not.toHaveBeenCalled()
  })

  it('starts a 14-day trial for a business that has none yet', async () => {
    saved(ON)
    db.subscription.findUnique.mockResolvedValue(null)
    db.subscription.create.mockImplementation(async ({ data }: { data: object }) => ({
      ...data,
      cancelAtPeriodEnd: false,
      stripeCustomerId: null,
      currentPeriodEnd: null,
    }))
    const status = await getBillingStatus('owner-1', NOW)
    expect(db.subscription.create).toHaveBeenCalledWith({
      data: { userId: 'owner-1', plan: 'UNLIMITED', status: 'TRIAL', trialEndsAt: new Date(NOW.getTime() + 14 * DAY) },
    })
    expect(status).toMatchObject({ state: 'trial', trialDaysLeft: 14, price: expect.stringContaining('$29 USD/month') })
  })

  it('never bills the platform owner', async () => {
    saved(ON)
    db.user.findUnique.mockResolvedValue({ role: 'admin' })
    expect((await getBillingStatus('cameron', NOW)).state).toBe('free')
    expect(db.subscription.create).not.toHaveBeenCalled()
  })

  it('blocks new work once the trial has ended, with words for the owner and for the team', async () => {
    saved(ON)
    db.subscription.findUnique.mockResolvedValue({ status: 'TRIAL', trialEndsAt: new Date(Date.now() - DAY) })
    expect(await newWorkBlockedReason('owner-1', true)).toMatch(/Subscribe in Settings > Billing/)
    expect(await newWorkBlockedReason('owner-1', false)).toMatch(/Ask the business owner/)
  })

  it('lets work through when the billing check itself fails', async () => {
    db.platformSetting.findUnique.mockRejectedValue(new Error('D1 hiccup'))
    jest.spyOn(console, 'error').mockImplementation(() => {})
    expect(await newWorkBlockedReason('owner-1', true)).toBeNull()
  })
})

describe('Stripe webhook', () => {
  const secret = 'whsec_test'
  const sign = (payload: string, t: number) =>
    `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`

  it('accepts only a fresh signature over the exact body', () => {
    const body = '{"id":"evt_1"}'
    const now = 1_800_000_000
    expect(verifyStripeSignature(body, sign(body, now), secret, now)).toBe(true)
    expect(verifyStripeSignature(body + ' ', sign(body, now), secret, now)).toBe(false)
    expect(verifyStripeSignature(body, sign(body, now - 600), secret, now)).toBe(false)
    expect(verifyStripeSignature(body, sign(body, now), 'whsec_other', now)).toBe(false)
    expect(verifyStripeSignature(body, undefined, secret, now)).toBe(false)
    expect(verifyStripeSignature(body, 't=abc,v1=zz', secret, now)).toBe(false)
  })

  const stripeSub = (id: string, status: string) => ({
    id,
    status,
    customer: 'cus_1',
    cancel_at_period_end: false,
    metadata: { ownerId: 'owner-1' },
    items: {
      data: [{ price: { id: 'price_1' }, current_period_start: 1_800_000_000, current_period_end: 1_802_592_000 }],
    },
  })

  it('saves a new subscription onto the owner', async () => {
    db.subscription.findUnique.mockResolvedValue({ stripeSubscriptionId: null, pastDueSince: null })
    await applyStripeSubscription('owner-1', stripeSub('sub_1', 'active'), { id: 'evt_1', created: 5 }, NOW)
    expect(db.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'owner-1' },
        update: expect.objectContaining({
          status: 'ACTIVE',
          stripeCustomerId: 'cus_1',
          stripeSubscriptionId: 'sub_1',
          currentPeriodEnd: new Date(1_802_592_000 * 1000),
          pastDueSince: null,
        }),
      })
    )
  })

  it('does not let an older subscription ending undo the current one', async () => {
    db.subscription.findUnique.mockResolvedValue({ stripeSubscriptionId: 'sub_new', pastDueSince: null })
    await applyStripeSubscription('owner-1', stripeSub('sub_old', 'canceled'), { id: 'evt_2' }, NOW)
    expect(db.subscription.upsert).not.toHaveBeenCalled()
  })

  it('reads the subscription from Stripe after checkout, so events out of order still land right', async () => {
    db.subscription.findUnique.mockResolvedValue(null)
    const fetchMock = jest.fn(async () => ({ ok: true, json: async () => stripeSub('sub_1', 'trialing') }))
    global.fetch = fetchMock as unknown as typeof fetch
    await handleStripeEvent(
      {
        id: 'evt_3',
        type: 'checkout.session.completed',
        data: { object: { mode: 'subscription', subscription: 'sub_1', client_reference_id: 'owner-1' } },
      },
      'sk_test_abc'
    )
    expect(fetchMock).toHaveBeenCalledWith('https://api.stripe.com/v1/subscriptions/sub_1', expect.anything())
    expect(db.subscription.upsert.mock.calls[0][0].create).toMatchObject({ userId: 'owner-1', status: 'ACTIVE' })
  })
})

describe('Stripe price from the saved amount', () => {
  it('reuses the price while the key, amount and currency stay the same', async () => {
    const previous = { ...ON, stripeProductId: 'prod_1', priceForKey: undefined as string | null | undefined }
    const fetchMock = jest.fn(async (_url: string) => ({ ok: true, json: async () => ({ id: 'new_id' }) }))
    global.fetch = fetchMock as unknown as typeof fetch

    // First save with this key makes a product and a price.
    const first = await withStripePrice(ON, {})
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.stripe.com/v1/products',
      'https://api.stripe.com/v1/prices',
    ])
    expect(first.stripePriceId).toBe('new_id')

    fetchMock.mockClear()
    const again = await withStripePrice({ ...ON }, { ...previous, ...first })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(again.stripePriceId).toBe('new_id')

    // A new amount gets a new price on the same product.
    await withStripePrice({ ...ON, monthlyPriceCents: 3900 }, { ...previous, ...first })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['https://api.stripe.com/v1/prices'])

    // So does a new driver price or a new number of included drivers.
    fetchMock.mockClear()
    await withStripePrice({ ...ON, extraDriverCents: 1000 }, { ...previous, ...first })
    await withStripePrice({ ...ON, includedDrivers: 5 }, { ...previous, ...first })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('makes one price: a flat amount for the included drivers, then an amount for each extra one', async () => {
    const bodies: Record<string, string>[] = []
    global.fetch = jest.fn(async (_url: string, init: { body: string }) => {
      bodies.push(Object.fromEntries(new URLSearchParams(init.body)))
      return { ok: true, json: async () => ({ id: 'new_id' }) }
    }) as unknown as typeof fetch
    await withStripePrice(ON, {})
    expect(bodies[1]).toEqual({
      product: 'new_id',
      nickname: 'Stopline monthly',
      currency: 'usd',
      'recurring[interval]': 'month',
      billing_scheme: 'tiered',
      tiers_mode: 'graduated',
      'tiers[0][up_to]': '3',
      'tiers[0][flat_amount]': '2900',
      'tiers[0][unit_amount]': '0',
      'tiers[1][up_to]': 'inf',
      'tiers[1][unit_amount]': '900',
    })
  })

  it.each(['monthlyPriceCents', 'includedDrivers', 'extraDriverCents'])('has no price without %s', async (part) => {
    expect((await withStripePrice({ ...ON, [part]: null }, ON)).stripePriceId).toBeNull()
  })

  it('form-encodes Stripe parameters and leaves empty ones out', () => {
    expect(formEncode({ 'line_items[0][price]': 'price_1', customer: undefined, quantity: 1 })).toBe(
      'line_items%5B0%5D%5Bprice%5D=price_1&quantity=1'
    )
  })
})

describe('drivers on the bill', () => {
  it.each([
    [0, '$29 USD/month'],
    [3, '$29 USD/month'],
    [4, '$38 USD/month'],
    [5, '$47 USD/month'],
  ])('%i drivers come to %s', async (count, monthlyTotal) => {
    saved(ON)
    drivers(count)
    expect(await currentBill('owner-1')).toEqual({ drivers: count, monthlyTotal })
  })

  it('counts only people who joined as a driver, once each, and never the owner', async () => {
    db.teamMember.findMany.mockResolvedValue([{ userId: 'd1' }, { userId: 'd1' }, { userId: 'd2' }])
    expect(await countDrivers('owner-1')).toBe(2)
    expect(db.teamMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          team: { ownerId: 'owner-1' },
          status: 'ACCEPTED',
          role: { in: expect.arrayContaining(['DRIVER']) },
          userId: { not: 'owner-1' },
        },
      })
    )
    expect(db.teamMember.findMany.mock.calls[0][0].where.role.in).not.toContain('DISPATCHER')
  })

  /** Stripe holding a subscription for this many drivers; remembers every change sent to it. */
  function stripeHolds(quantity: number) {
    const changes: { url: string; body: string }[] = []
    global.fetch = jest.fn(async (url: string, init: { method: string; body?: string }) => {
      if (init.method === 'POST') changes.push({ url, body: init.body ?? '' })
      return { ok: true, json: async () => ({ id: 'sub_1', items: { data: [{ id: 'si_1', quantity }] } }) }
    }) as unknown as typeof fetch
    return changes
  }

  it('sends a new driver count to Stripe for the next bill, with nothing charged now', async () => {
    saved(ON)
    drivers(4)
    db.subscription.findUnique.mockResolvedValue({ stripeSubscriptionId: 'sub_1', status: 'ACTIVE' })
    const changes = stripeHolds(3)
    await syncDriverCount('owner-1')
    expect(changes).toEqual([
      { url: 'https://api.stripe.com/v1/subscription_items/si_1', body: 'quantity=4&proration_behavior=none' },
    ])
  })

  it('keeps one on the bill when the last driver leaves, and sends nothing when the count is the same', async () => {
    saved(ON)
    db.subscription.findUnique.mockResolvedValue({ stripeSubscriptionId: 'sub_1', status: 'ACTIVE' })
    const changes = stripeHolds(1)
    await syncDriverCount('owner-1')
    expect(changes).toEqual([])
  })

  it('leaves Stripe alone while billing is off, in the free trial and after cancelling', async () => {
    const changes = stripeHolds(1)
    drivers(5)
    saved(null)
    await syncDriverCount('owner-1')
    saved(ON)
    db.subscription.findUnique.mockResolvedValue({ stripeSubscriptionId: null, status: 'TRIAL', trialEndsAt: NOW })
    await syncDriverCount('owner-1')
    db.subscription.findUnique.mockResolvedValue({ stripeSubscriptionId: 'sub_1', status: 'CANCELLED' })
    await syncDriverCount('owner-1')
    expect(changes).toEqual([])
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('never stops a team change when Stripe is down', async () => {
    saved(ON)
    drivers(4)
    db.subscription.findUnique.mockResolvedValue({ stripeSubscriptionId: 'sub_1', status: 'ACTIVE' })
    global.fetch = jest.fn().mockRejectedValue(new Error('down')) as unknown as typeof fetch
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    await expect(syncDriverCount('owner-1')).resolves.toBeUndefined()
    expect(log).toHaveBeenCalled()
  })
})
