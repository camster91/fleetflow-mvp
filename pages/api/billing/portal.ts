import type { NextApiRequest, NextApiResponse } from 'next'
import { assertSameOrigin, requireTenantContext } from '../../../lib/apiAuth'
import { rateLimitMiddleware } from '../../../lib/rateLimit'
import { prisma } from '../../../lib/prisma'
import { billingIsOn, loadBillingSettings } from '../../../lib/billing'
import { stripeRequest } from '../../../lib/stripe'
import { siteUrl } from '../../../lib/siteUrl'

/** Opens Stripe's customer portal, where the owner changes their card, sees invoices or cancels. */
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
  const subscription = await prisma.subscription.findUnique({
    where: { userId: tenant.ownerId },
    select: { stripeCustomerId: true },
  })
  if (!billingIsOn(settings) || !subscription?.stripeCustomerId) {
    return res.status(409).json({ error: 'Subscribe first. Billing details show up here after that.' })
  }
  try {
    const portal = await stripeRequest<{ url?: string }>(
      settings.stripeSecretKey!,
      'POST',
      '/billing_portal/sessions',
      {
        customer: subscription.stripeCustomerId,
        return_url: `${siteUrl()}/settings/billing`,
        configuration: settings.portalConfigurationId,
      }
    )
    if (!portal.url) throw new Error('Stripe returned no portal address')
    return res.json({ url: portal.url })
  } catch (error) {
    console.error('Stripe customer portal could not open:', (error as Error).message)
    return res.status(502).json({ error: 'Stripe could not open your billing page. Try again in a minute.' })
  }
}
