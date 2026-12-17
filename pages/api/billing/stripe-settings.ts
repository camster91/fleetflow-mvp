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
  saveBillingSettings,
  withStripePrice,
  type BillingSettings,
} from '../../../lib/billing'
import { StripeError } from '../../../lib/stripe'
import { siteUrl } from '../../../lib/siteUrl'

const schema = z
  .object({
    // Blank keeps what is saved, so the form never has to show a secret back.
    stripeSecretKey: z.string().trim().max(255).optional(),
    webhookSecret: z.string().trim().max(255).optional(),
    // "29" or "29.99"; blank means no price yet (billing stays off).
    monthlyPrice: z.string().trim().max(12).optional(),
    currency: z.string().trim().toLowerCase().max(3).optional(),
  })
  .strict()

const SECRET_KEY = /^(sk|rk)_(test|live)_[A-Za-z0-9]+$/
const WEBHOOK_SECRET = /^whsec_\S+$/
const PRICE = /^\d{1,6}(\.\d{1,2})?$/
const CURRENCY = /^[a-z]{3}$/

/** What the settings page shows. Secrets are never sent back, only whether one is saved. */
function view(settings: BillingSettings) {
  const key = settings.stripeSecretKey
  return {
    secretKeySet: Boolean(key),
    secretKeyHint: key ? `${key.slice(0, 8)}…${key.slice(-4)}` : null,
    webhookSecretSet: Boolean(settings.webhookSecret),
    monthlyPrice: settings.monthlyPriceCents ? (settings.monthlyPriceCents / 100).toFixed(2) : '',
    currency: settings.currency ?? 'usd',
    price: priceLabel(settings),
    billingOn: billingIsOn(settings),
    webhookUrl: `${siteUrl()}/api/billing/webhook`,
  }
}

/** The platform owner's Stripe settings: secret key, webhook signing secret and monthly price. */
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
    await clearBillingSettings()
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
  if (input.webhookSecret && !WEBHOOK_SECRET.test(input.webhookSecret))
    return res.status(400).json({ error: 'The webhook signing secret starts with whsec_.', field: 'webhookSecret' })
  if (input.monthlyPrice && !PRICE.test(input.monthlyPrice))
    return res
      .status(400)
      .json({ error: 'Enter the monthly price as a number, like 29 or 29.99.', field: 'monthlyPrice' })
  const currency = input.currency || 'usd'
  if (!CURRENCY.test(currency))
    return res.status(400).json({ error: 'Use a three-letter currency code, like USD or CAD.', field: 'currency' })
  const cents = input.monthlyPrice ? Math.round(Number(input.monthlyPrice) * 100) : null
  if (cents !== null && cents < 50)
    return res.status(400).json({ error: 'Stripe needs a price of at least 0.50.', field: 'monthlyPrice' })

  const previous = await loadBillingSettings()
  let next: BillingSettings = {
    ...previous,
    stripeSecretKey: input.stripeSecretKey || previous.stripeSecretKey,
    webhookSecret: input.webhookSecret || previous.webhookSecret,
    monthlyPriceCents: cents,
    currency,
  }
  try {
    // Makes the Stripe product and price, which also checks the key works.
    next = await withStripePrice(next, previous)
  } catch (error) {
    const message = error instanceof StripeError ? error.message : 'Stripe could not be reached.'
    return res.status(400).json({ error: `Stripe said: ${message}`, field: 'stripeSecretKey' })
  }
  await saveBillingSettings(next, session.user.id)
  return res.json(view(next))
}
