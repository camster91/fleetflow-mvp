import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { assertSameOrigin, requireSession } from '../../../lib/apiAuth'
import { rateLimitMiddleware } from '../../../lib/rateLimit'
import {
  billingIsOn,
  clearBillingSettings,
  isPlatformOwner,
  loadBillingSettings,
  priceLabel,
  removeOldWebhook,
  saveBillingSettings,
  withStripeConnection,
  withStripePrice,
  type BillingSettings,
} from '../../../lib/billing'
import { StripeError } from '../../../lib/stripe'
import { siteUrl } from '../../../lib/siteUrl'

const schema = z
  .object({
    // Blank keeps what is saved, so the form never has to show a secret back.
    stripeSecretKey: z.string().trim().max(255).optional(),
    // "29" or "29.99"
    monthlyPrice: z.string().trim().max(12).default(''),
    /** Drivers the monthly price covers, e.g. "3". */
    includedDrivers: z.string().trim().max(4).default(''),
    /** Monthly price for each driver above that, e.g. "9". */
    extraDriverPrice: z.string().trim().max(12).default(''),
    currency: z.string().trim().toLowerCase().max(3).optional(),
  })
  .strict()

const SECRET_KEY = /^(sk|rk)_(test|live)_[A-Za-z0-9]+$/
const PRICE = /^\d{1,6}(\.\d{1,2})?$/
const toCents = (price: string) => Math.round(Number(price) * 100)
const fromCents = (cents?: number | null) => (cents ? (cents / 100).toFixed(2) : '')
const CURRENCY = /^[a-z]{3}$/

/** What the settings page shows. Secrets are never sent back, only whether one is saved. */
function view(settings: BillingSettings) {
  const key = settings.stripeSecretKey
  return {
    secretKeySet: Boolean(key),
    secretKeyHint: key ? `${key.slice(0, 8)}…${key.slice(-4)}` : null,
    monthlyPrice: fromCents(settings.monthlyPriceCents),
    includedDrivers: settings.includedDrivers ? String(settings.includedDrivers) : '',
    extraDriverPrice: fromCents(settings.extraDriverCents),
    currency: settings.currency ?? 'usd',
    price: priceLabel(settings),
    billingOn: billingIsOn(settings),
  }
}

/** The platform owner's Stripe settings: one secret key and the monthly price. Stopline sets up the rest. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!['GET', 'PUT', 'DELETE'].includes(req.method || '')) {
    res.setHeader('Allow', 'GET, PUT, DELETE')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  if (!assertSameOrigin(req, res)) return
  const session = await requireSession(req, res)
  if (!session) return
  if (!(await isPlatformOwner(session.user.id))) return res.status(403).json({ error: 'Forbidden' })
  if (!(await rateLimitMiddleware(req, res, 'admin', `stripe-settings:${session.user.id}`))) return

  if (req.method === 'GET') return res.json(view(await loadBillingSettings()))

  if (req.method === 'DELETE') {
    const previous = await loadBillingSettings()
    await clearBillingSettings()
    await removeOldWebhook(previous)
    return res.json(view({}))
  }

  const parsed = schema.safeParse(req.body ?? {})
  if (!parsed.success) return res.status(400).json({ error: 'Check the form and try again.' })
  const input = parsed.data
  if (input.stripeSecretKey && !SECRET_KEY.test(input.stripeSecretKey))
    return res.status(400).json({
      error: 'The secret key starts with sk_live_ or sk_test_ (or rk_ for a restricted key).',
      field: 'stripeSecretKey',
    })
  // Every part of the plan is needed, so a blank one is an error and never a quiet save with billing off.
  if (!PRICE.test(input.monthlyPrice))
    return res
      .status(400)
      .json({ error: 'Enter the monthly price as a number, like 29 or 29.99.', field: 'monthlyPrice' })
  const monthlyPriceCents = toCents(input.monthlyPrice)
  if (monthlyPriceCents < 50)
    return res.status(400).json({ error: 'Stripe needs a price of at least 0.50.', field: 'monthlyPrice' })
  if (!/^[1-9]\d{0,3}$/.test(input.includedDrivers))
    return res.status(400).json({ error: 'Enter how many drivers are included, like 3.', field: 'includedDrivers' })
  const extraDriverCents = PRICE.test(input.extraDriverPrice) ? toCents(input.extraDriverPrice) : 0
  if (!extraDriverCents)
    return res.status(400).json({ error: 'Enter the price for each extra driver, like 9.', field: 'extraDriverPrice' })
  const currency = input.currency || 'usd'
  if (!CURRENCY.test(currency))
    return res.status(400).json({ error: 'Use a three-letter currency code, like USD or CAD.', field: 'currency' })

  const previous = await loadBillingSettings()
  if (!input.stripeSecretKey && !previous.stripeSecretKey)
    return res.status(400).json({ error: 'Paste your Stripe secret key.', field: 'stripeSecretKey' })
  let next: BillingSettings = {
    ...previous,
    stripeSecretKey: input.stripeSecretKey || previous.stripeSecretKey,
    monthlyPriceCents,
    includedDrivers: Number(input.includedDrivers),
    extraDriverCents,
    currency,
  }
  try {
    // Makes the Stripe product and price, then the webhook and customer portal. This also checks the key.
    next = await withStripePrice(next, previous)
    next = await withStripeConnection(next, previous, `${siteUrl()}/api/billing/webhook`)
  } catch (error) {
    const message = error instanceof StripeError ? error.message : 'Stripe could not be reached.'
    return res.status(400).json({ error: `Stripe said: ${message}`, field: 'stripeSecretKey' })
  }
  await saveBillingSettings(next, session.user.id)
  await removeOldWebhook(previous, next.webhookId)
  return res.json(view(next))
}
