/**
 * The few Stripe calls billing needs, made with fetch against Stripe's REST API (no Stripe SDK).
 * The secret key comes from the platform owner's saved settings (lib/billing.ts), never from env.
 */
import crypto from 'crypto'

const STRIPE_API = 'https://api.stripe.com/v1'

export class StripeError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'StripeError'
  }
}

type Params = Record<string, string | number | boolean | null | undefined>

/** Stripe takes form-encoded bodies with bracketed keys, e.g. line_items[0][price]. Empty values are left out. */
export function formEncode(params: Params): string {
  const body = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    body.append(key, String(value))
  }
  return body.toString()
}

export async function stripeRequest<T = Record<string, unknown>>(
  secretKey: string,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  params: Params = {}
): Promise<T> {
  const encoded = formEncode(params)
  const url = method === 'GET' && encoded ? `${STRIPE_API}${path}?${encoded}` : `${STRIPE_API}${path}`
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: method === 'POST' ? encoded : undefined,
  })
  const data = (await response.json().catch(() => ({}))) as { error?: { message?: string } }
  if (!response.ok) {
    throw new StripeError(data.error?.message || `Stripe answered ${response.status}`, response.status)
  }
  return data as T
}

/**
 * Check a Stripe-Signature header against the raw request body: an HMAC-SHA256 of "timestamp.body"
 * with the webhook signing secret, within five minutes of the timestamp.
 */
export function verifyStripeSignature(
  payload: string,
  header: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300
): boolean {
  if (!header || !secret) return false
  let timestamp = ''
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const [key, value] = part.trim().split('=', 2)
    if (key === 't') timestamp = value ?? ''
    else if (key === 'v1' && value) signatures.push(value)
  }
  const seconds = Number(timestamp)
  if (!timestamp || !Number.isInteger(seconds) || signatures.length === 0) return false
  if (Math.abs(nowSeconds - seconds) > toleranceSeconds) return false

  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`, 'utf8').digest()
  return signatures.some((signature) => {
    if (!/^[0-9a-f]{64}$/i.test(signature)) return false
    return crypto.timingSafeEqual(expected, Buffer.from(signature, 'hex'))
  })
}
