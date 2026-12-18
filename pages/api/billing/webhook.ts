import type { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '../../../lib/prisma'
import { handleStripeEvent, loadBillingSettings, type StripeEvent } from '../../../lib/billing'
import { verifyStripeSignature } from '../../../lib/stripe'

// The signature is over the exact bytes Stripe sent, so read the body ourselves.
export const config = { api: { bodyParser: false } }

function readRawBody(req: NextApiRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer | string) => chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/**
 * Stripe calls this when a subscription starts, changes or ends. Add it in Stripe (Developers >
 * Webhooks) with the events checkout.session.completed and customer.subscription.created, .updated
 * and .deleted, and save its signing secret on Settings > Stripe. No cookie or origin: the signature
 * is the check.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const settings = await loadBillingSettings()
  if (!settings.stripeSecretKey || !settings.webhookSecret) {
    return res.status(503).json({ error: 'Billing is not set up' })
  }
  const payload = await readRawBody(req)
  const header = req.headers['stripe-signature']
  if (!verifyStripeSignature(payload, Array.isArray(header) ? header[0] : header, settings.webhookSecret)) {
    return res.status(400).json({ error: 'Invalid signature' })
  }

  let event: StripeEvent
  try {
    event = JSON.parse(payload) as StripeEvent
  } catch {
    return res.status(400).json({ error: 'Invalid payload' })
  }
  if (typeof event?.id !== 'string' || typeof event.type !== 'string') {
    return res.status(400).json({ error: 'Invalid payload' })
  }

  // Record the event first so a redelivery is not applied twice.
  try {
    await prisma.stripeWebhookEvent.create({ data: { id: event.id, type: event.type } })
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return res.json({ received: true })
    throw error
  }
  try {
    await handleStripeEvent(event, settings.stripeSecretKey)
  } catch (error) {
    // Forget the event so Stripe's retry gets applied.
    await prisma.stripeWebhookEvent.delete({ where: { id: event.id } }).catch(() => undefined)
    console.error('Stripe webhook failed:', event.type, (error as Error).message)
    return res.status(500).json({ error: 'Could not apply the event' })
  }
  return res.json({ received: true })
}
