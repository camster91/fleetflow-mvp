import type { NextApiRequest, NextApiResponse } from 'next'
import { assertSameOrigin, requireTenantContext } from '../../../lib/apiAuth'
import { rateLimitMiddleware } from '../../../lib/rateLimit'
import { prisma } from '../../../lib/prisma'
import {
  billedDrivers,
  billingIsOn,
  getOrStartSubscription,
  isPlatformOwner,
  loadBillingSettings,
} from '../../../lib/billing'
import { stripeRequest } from '../../../lib/stripe'
import { siteUrl } from '../../../lib/siteUrl'
import { SubscriptionStatus } from '../../../types'

// Stripe Checkout needs a trial end at least 48 hours away; below that the owner is charged now.
const MIN_TRIAL_CARRYOVER_MS = 49 * 60 * 60 * 1000

/**
 * Starts Stripe Checkout for the business owner. Days left in the free trial carry over, so
 * subscribing early never costs trial days. Returns the Checkout address to open.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!assertSameOrigin(req, res)) return
  const context = await requireTenantContext(req, res)
  if (!context) return
  const { session, tenant } = context
  if (tenant.role !== 'OWNER') return res.status(403).json({ error: 'Only the business owner can manage billing.' })
  if (!(await rateLimitMiddleware(req, res, 'api', `billing:${session.user.id}`))) return

  const settings = await loadBillingSettings()
  if (!billingIsOn(settings) || (await isPlatformOwner(tenant.ownerId))) {
    return res.status(409).json({ error: 'There is nothing to pay for right now.' })
  }
  const subscription = await getOrStartSubscription(tenant.ownerId)
  if (
    subscription.stripeSubscriptionId &&
    (subscription.status === SubscriptionStatus.ACTIVE || subscription.status === SubscriptionStatus.PAST_DUE)
  ) {
    return res.status(409).json({ error: 'You are already subscribed. Use Manage billing to make changes.' })
  }

  const owner = await prisma.user.findUnique({ where: { id: tenant.ownerId }, select: { email: true } })
  const trialEndsAt = subscription.trialEndsAt ? new Date(subscription.trialEndsAt).getTime() : 0
  const base = siteUrl()
  try {
    const checkout = await stripeRequest<{ url?: string }>(settings.stripeSecretKey!, 'POST', '/checkout/sessions', {
      mode: 'subscription',
      'line_items[0][price]': settings.stripePriceId!,
      'line_items[0][quantity]': await billedDrivers(tenant.ownerId),
      success_url: `${base}/settings/billing?checkout=done`,
      cancel_url: `${base}/settings/billing`,
      client_reference_id: tenant.ownerId,
      'metadata[ownerId]': tenant.ownerId,
      'subscription_data[metadata][ownerId]': tenant.ownerId,
      'subscription_data[trial_end]':
        trialEndsAt - Date.now() > MIN_TRIAL_CARRYOVER_MS ? Math.floor(trialEndsAt / 1000) : undefined,
      customer: subscription.stripeCustomerId ?? undefined,
      customer_email: subscription.stripeCustomerId ? undefined : owner?.email,
    })
    if (!checkout.url) throw new Error('Stripe returned no Checkout address')
    return res.json({ url: checkout.url })
  } catch (error) {
    console.error('Stripe Checkout could not start:', (error as Error).message)
    return res.status(502).json({ error: 'Stripe could not open checkout. Try again in a minute.' })
  }
}
