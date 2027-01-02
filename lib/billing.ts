/**
 * One paid plan with a 14-day free trial.
 *
 * - The platform owner (the account with User.role 'admin', made by `npm run account-link`) saves the
 *   Stripe secret key and the monthly price on /settings/stripe. Stopline makes the product, price,
 *   webhook and customer portal in Stripe itself. Everything is stored encrypted in PlatformSetting,
 *   not in Cloudflare secrets.
 * - Billing is on only when the key and a price are both saved. Until then nothing is blocked and
 *   nothing is shown.
 * - Each business is billed through its owner (the team owner, or the person in a personal workspace):
 *   one Subscription row per owner. A new business gets 14 days from sign-up; a business that existed
 *   before billing was turned on gets 14 days from the first time billing looks at it.
 * - After the trial, without a live subscription, creating new deliveries is refused. Reading data and
 *   drivers working their current stops keep working.
 */
import crypto from 'crypto'
import type { Subscription } from '@prisma/client'
import { prisma } from './prisma'
import { decryptSecret, encryptSecret } from './cryptoSecrets'
import { stripeRequest, StripeError } from './stripe'
import { DRIVER_ROLE_VALUES } from './permissions'
import { PlanType, SubscriptionStatus } from '../types'

export const TRIAL_DAYS = 14
const DAY_MS = 86_400_000
const BILLING_SETTING_KEY = 'billing'

export interface BillingSettings {
  stripeSecretKey?: string
  /** Signing secret of the webhook Stopline made in Stripe. Stripe shows it only when it is made. */
  webhookSecret?: string | null
  webhookId?: string | null
  /** The customer portal settings Stopline made in Stripe (change card, see invoices, cancel). */
  portalConfigurationId?: string | null
  /** Which secret key and address the webhook and portal were made for. */
  connectionFor?: string | null
  /** Monthly price in the currency's smallest unit (cents). */
  monthlyPriceCents?: number | null
  /** Drivers the monthly price covers. */
  includedDrivers?: number | null
  /** Monthly price for each driver above that, in cents. */
  extraDriverCents?: number | null
  /** Lower-case ISO currency code, e.g. usd or cad. */
  currency?: string
  /** The Stripe price made from the amount above, used by Checkout. */
  stripePriceId?: string | null
  stripeProductId?: string | null
  /** Which secret key made the price and product, so a new key (or test to live) gets its own. */
  priceForKey?: string | null
}

export type BillingState = 'off' | 'free' | 'trial' | 'active' | 'past_due' | 'ended'

export interface BillingStatus {
  state: BillingState
  price: string | null
  trialEndsAt: string | null
  trialDaysLeft: number | null
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  hasStripeCustomer: boolean
}

// ─── Platform owner's settings ───────────────────────────────────────────────

export async function loadBillingSettings(): Promise<BillingSettings> {
  const row = await prisma.platformSetting.findUnique({ where: { key: BILLING_SETTING_KEY } })
  if (!row) return {}
  try {
    return JSON.parse(decryptSecret(row.envelope)) as BillingSettings
  } catch {
    console.error('Saved billing settings could not be read; billing stays off')
    return {}
  }
}

export async function saveBillingSettings(settings: BillingSettings, updatedById: string): Promise<void> {
  const envelope = encryptSecret(JSON.stringify(settings))
  await prisma.platformSetting.upsert({
    where: { key: BILLING_SETTING_KEY },
    create: { key: BILLING_SETTING_KEY, envelope, updatedById },
    update: { envelope, updatedById },
  })
}

export async function clearBillingSettings(): Promise<void> {
  await prisma.platformSetting.deleteMany({ where: { key: BILLING_SETTING_KEY } })
}

export function billingIsOn(settings: BillingSettings): boolean {
  return Boolean(settings.stripeSecretKey && settings.webhookSecret && settings.stripePriceId)
}

/** "$29" */
function formatAmount(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

/** "$29 USD/month" */
export function formatMonthlyPrice(cents: number, currency: string): string {
  return `${formatAmount(cents, currency)} ${currency.toUpperCase()}/month`
}

/** The whole plan, or null when any part of it is missing. */
function savedPlan({ monthlyPriceCents, includedDrivers, extraDriverCents, currency }: BillingSettings) {
  if (!monthlyPriceCents || !includedDrivers || !extraDriverCents || !currency) return null
  return { monthlyPriceCents, includedDrivers, extraDriverCents, currency }
}

/** "$29 USD/month with 3 drivers, plus $9 for each extra driver" */
export function priceLabel(settings: BillingSettings): string | null {
  const plan = savedPlan(settings)
  if (!billingIsOn(settings) || !plan) return null
  const included = plan.includedDrivers === 1 ? '1 driver' : `${plan.includedDrivers} drivers`
  return `${formatMonthlyPrice(plan.monthlyPriceCents, plan.currency)} with ${included}, plus ${formatAmount(plan.extraDriverCents, plan.currency)} for each extra driver`
}

/** The price for the home page, or null when billing is off. Never throws. */
export async function publicPriceLabel(): Promise<string | null> {
  try {
    return priceLabel(await loadBillingSettings())
  } catch {
    return null
  }
}

/** Short fingerprint of a secret key; never the key itself. */
export function keyFingerprint(secretKey: string): string {
  return crypto.createHash('sha256').update(secretKey).digest('hex').slice(0, 16)
}

/**
 * Make the Stripe product and monthly price for the saved plan when there is none yet, or when the
 * plan or secret key changed. Existing subscribers stay on the price they signed up at.
 *
 * It is one Stripe price with two steps: a flat amount up to the included drivers, then an amount for
 * each driver above that. The quantity on a subscription is the number of drivers.
 */
export async function withStripePrice(next: BillingSettings, previous: BillingSettings): Promise<BillingSettings> {
  const plan = savedPlan(next)
  if (!next.stripeSecretKey || !plan) {
    return { ...next, stripePriceId: null }
  }
  const fingerprint = keyFingerprint(next.stripeSecretKey)
  const sameKey = previous.priceForKey === fingerprint
  if (
    sameKey &&
    previous.stripePriceId &&
    previous.monthlyPriceCents === plan.monthlyPriceCents &&
    previous.includedDrivers === plan.includedDrivers &&
    previous.extraDriverCents === plan.extraDriverCents &&
    previous.currency === plan.currency
  ) {
    return { ...next, stripePriceId: previous.stripePriceId, stripeProductId: previous.stripeProductId }
  }
  const productId =
    sameKey && previous.stripeProductId
      ? previous.stripeProductId
      : (await stripeRequest<{ id: string }>(next.stripeSecretKey, 'POST', '/products', { name: 'Stopline' })).id
  const price = await stripeRequest<{ id: string }>(next.stripeSecretKey, 'POST', '/prices', {
    product: productId,
    currency: plan.currency,
    'recurring[interval]': 'month',
    billing_scheme: 'tiered',
    tiers_mode: 'graduated',
    'tiers[0][up_to]': plan.includedDrivers,
    'tiers[0][flat_amount]': plan.monthlyPriceCents,
    'tiers[0][unit_amount]': 0,
    'tiers[1][up_to]': 'inf',
    'tiers[1][unit_amount]': plan.extraDriverCents,
    nickname: 'Stopline monthly',
  })
  return { ...next, stripeProductId: productId, stripePriceId: price.id, priceForKey: fingerprint }
}

/** What Stripe tells Stopline about: a business subscribing, paying late or cancelling. */
export const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
]

/**
 * Make the webhook and customer portal in Stripe, so the platform owner only ever pastes a key.
 * Kept while the key and the app's address stay the same.
 */
export async function withStripeConnection(
  next: BillingSettings,
  previous: BillingSettings,
  webhookUrl: string
): Promise<BillingSettings> {
  if (!next.stripeSecretKey) {
    return { ...next, webhookSecret: null, webhookId: null, portalConfigurationId: null, connectionFor: null }
  }
  const connectionFor = `${keyFingerprint(next.stripeSecretKey)} ${webhookUrl}`
  if (previous.connectionFor === connectionFor && previous.webhookSecret) return next

  const portal = await stripeRequest<{ id: string }>(next.stripeSecretKey, 'POST', '/billing_portal/configurations', {
    'features[customer_update][enabled]': true,
    'features[customer_update][allowed_updates][0]': 'email',
    'features[customer_update][allowed_updates][1]': 'address',
    'features[invoice_history][enabled]': true,
    'features[payment_method_update][enabled]': true,
    'features[subscription_cancel][enabled]': true,
    'features[subscription_cancel][mode]': 'at_period_end',
  })
  // Last, so nothing after it can fail and leave a webhook whose signing secret was never saved.
  const webhook = await stripeRequest<{ id: string; secret: string }>(
    next.stripeSecretKey,
    'POST',
    '/webhook_endpoints',
    {
      url: webhookUrl,
      description: 'Stopline billing',
      ...Object.fromEntries(WEBHOOK_EVENTS.map((name, i) => [`enabled_events[${i}]`, name])),
    }
  )
  return {
    ...next,
    webhookSecret: webhook.secret,
    webhookId: webhook.id,
    portalConfigurationId: portal.id,
    connectionFor,
  }
}

/** Remove a webhook Stopline made that is no longer used. A failure only leaves a spare one in Stripe. */
export async function removeOldWebhook(previous: BillingSettings, currentWebhookId?: string | null): Promise<void> {
  if (!previous.stripeSecretKey || !previous.webhookId || previous.webhookId === currentWebhookId) return
  try {
    await stripeRequest(previous.stripeSecretKey, 'DELETE', `/webhook_endpoints/${previous.webhookId}`)
  } catch (error) {
    console.warn('The old Stripe webhook could not be removed:', (error as Error).message)
  }
}

/** The platform owner is the account made by `npm run account-link` (User.role 'admin'). */
export async function isPlatformOwner(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } })
  return user?.role === 'admin'
}

// ─── A business's subscription ───────────────────────────────────────────────

export function newTrial(ownerId: string, now = new Date()) {
  return {
    userId: ownerId,
    plan: PlanType.UNLIMITED,
    status: SubscriptionStatus.TRIAL,
    trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * DAY_MS),
  }
}

/** The owner's subscription row, starting the 14-day trial if they have none yet. */
export async function getOrStartSubscription(ownerId: string, now = new Date()): Promise<Subscription> {
  const existing = await prisma.subscription.findUnique({ where: { userId: ownerId } })
  if (existing) return existing
  try {
    return await prisma.subscription.create({ data: newTrial(ownerId, now) })
  } catch (error) {
    // Two requests starting the same trial: the unique userId keeps one row; use it.
    if ((error as { code?: string }).code === 'P2002') {
      const row = await prisma.subscription.findUnique({ where: { userId: ownerId } })
      if (row) return row
    }
    throw error
  }
}

export function accessFor(
  subscription: Pick<Subscription, 'status' | 'trialEndsAt'>,
  now = new Date()
): { state: Exclude<BillingState, 'off' | 'free'>; trialDaysLeft: number | null } {
  if (subscription.status === SubscriptionStatus.ACTIVE) return { state: 'active', trialDaysLeft: null }
  // Stripe keeps retrying a failed payment; keep the business running while it does.
  if (subscription.status === SubscriptionStatus.PAST_DUE) return { state: 'past_due', trialDaysLeft: null }
  const trialEndsAt = subscription.trialEndsAt ? new Date(subscription.trialEndsAt) : null
  if (trialEndsAt && trialEndsAt.getTime() > now.getTime()) {
    return { state: 'trial', trialDaysLeft: Math.ceil((trialEndsAt.getTime() - now.getTime()) / DAY_MS) }
  }
  return { state: 'ended', trialDaysLeft: 0 }
}

const OFF: BillingStatus = {
  state: 'off',
  price: null,
  trialEndsAt: null,
  trialDaysLeft: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  hasStripeCustomer: false,
}

export async function getBillingStatus(ownerId: string, now = new Date()): Promise<BillingStatus> {
  const settings = await loadBillingSettings()
  if (!billingIsOn(settings)) return OFF
  const price = priceLabel(settings)
  // The platform owner's own business is never billed.
  if (await isPlatformOwner(ownerId)) return { ...OFF, state: 'free', price }
  const subscription = await getOrStartSubscription(ownerId, now)
  const { state, trialDaysLeft } = accessFor(subscription, now)
  return {
    state,
    price,
    trialEndsAt: subscription.trialEndsAt ? new Date(subscription.trialEndsAt).toISOString() : null,
    trialDaysLeft,
    currentPeriodEnd: subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toISOString() : null,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    hasStripeCustomer: Boolean(subscription.stripeCustomerId),
  }
}

/**
 * Why this business can't create new work right now, or null when it can. A billing problem on our
 * side never stops a business: any error lets the request through.
 */
export async function newWorkBlockedReason(ownerId: string, isOwner: boolean): Promise<string | null> {
  try {
    const { state } = await getBillingStatus(ownerId)
    if (state !== 'ended') return null
    return isOwner
      ? 'Your free trial has ended. Subscribe in Settings > Billing to add new deliveries.'
      : 'The free trial has ended. Ask the business owner to subscribe to add new deliveries.'
  } catch {
    console.error('Billing check failed; letting the request through')
    return null
  }
}

// ─── Drivers on the bill ─────────────────────────────────────────────────────

/**
 * People who joined one of this owner's teams as a driver. Invites nobody has accepted, office users and
 * the owner don't count, and someone who drives for two of the owner's teams counts once.
 */
export async function countDrivers(ownerId: string): Promise<number> {
  const rows = await prisma.teamMember.findMany({
    where: { team: { ownerId }, status: 'ACCEPTED', role: { in: DRIVER_ROLE_VALUES }, userId: { not: ownerId } },
    select: { userId: true },
  })
  return new Set(rows.flatMap((row) => row.userId ?? [])).size
}

/** What this business pays a month with the drivers it has now, e.g. 5 drivers and "$47 USD/month". */
export async function currentBill(ownerId: string): Promise<{ drivers: number; monthlyTotal: string } | null> {
  const plan = savedPlan(await loadBillingSettings())
  if (!plan) return null
  const drivers = await countDrivers(ownerId)
  const extra = Math.max(0, drivers - plan.includedDrivers)
  return {
    drivers,
    monthlyTotal: formatMonthlyPrice(plan.monthlyPriceCents + extra * plan.extraDriverCents, plan.currency),
  }
}

/** The quantity on the Stripe subscription. Stripe needs at least one to charge the monthly price. */
export const billedDrivers = async (ownerId: string) => Math.max(1, await countDrivers(ownerId))

/**
 * Tell Stripe how many drivers a subscribed business has. Called whenever a driver joins, leaves or
 * changes role. The change shows on the next bill, with nothing charged or credited for the current
 * month. Never throws: a Stripe problem must not stop someone changing their team.
 */
export async function syncDriverCount(ownerId: string): Promise<void> {
  try {
    const { stripeSecretKey } = await loadBillingSettings()
    if (!stripeSecretKey) return
    const row = await prisma.subscription.findUnique({ where: { userId: ownerId } })
    if (!row?.stripeSubscriptionId || !['active', 'past_due'].includes(accessFor(row).state)) return
    const item = (await fetchSubscription(stripeSecretKey, row.stripeSubscriptionId)).items?.data?.[0]
    const quantity = await billedDrivers(ownerId)
    if (!item?.id || item.quantity === quantity) return
    await stripeRequest(stripeSecretKey, 'POST', `/subscription_items/${encodeURIComponent(item.id)}`, {
      quantity,
      proration_behavior: 'none',
    })
  } catch (error) {
    console.error('The driver count could not be sent to Stripe:', (error as Error).message)
  }
}

// ─── Stripe webhook ───────────────────────────────────────────────────────────

interface StripeSubscription {
  id: string
  status: string
  customer: string | { id: string }
  cancel_at_period_end?: boolean
  current_period_start?: number
  current_period_end?: number
  metadata?: Record<string, string>
  items?: {
    data?: {
      id?: string
      quantity?: number
      price?: { id?: string }
      current_period_start?: number
      current_period_end?: number
    }[]
  }
}

export interface StripeEvent {
  id: string
  type: string
  created?: number
  data?: { object?: Record<string, unknown> }
}

const STRIPE_STATUS: Record<string, SubscriptionStatus> = {
  active: SubscriptionStatus.ACTIVE,
  trialing: SubscriptionStatus.ACTIVE,
  past_due: SubscriptionStatus.PAST_DUE,
  unpaid: SubscriptionStatus.UNPAID,
  incomplete: SubscriptionStatus.UNPAID,
  paused: SubscriptionStatus.UNPAID,
  canceled: SubscriptionStatus.CANCELLED,
  incomplete_expired: SubscriptionStatus.CANCELLED,
}

const toDate = (seconds: number | undefined) => (typeof seconds === 'number' ? new Date(seconds * 1000) : null)
const idOf = (value: unknown): string | null =>
  typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value ? String(value.id) : null

/** Save what Stripe says about a business's subscription onto its owner's row. */
export async function applyStripeSubscription(
  ownerId: string | null | undefined,
  subscription: StripeSubscription,
  event: Pick<StripeEvent, 'id' | 'created'>,
  now = new Date()
): Promise<void> {
  if (!ownerId) {
    console.warn('Stripe subscription with no Stopline business; ignored')
    return
  }
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { id: true } })
  if (!owner) return
  const existing = await prisma.subscription.findUnique({ where: { userId: ownerId } })
  const status = STRIPE_STATUS[subscription.status] ?? SubscriptionStatus.UNPAID
  const live = status === SubscriptionStatus.ACTIVE || status === SubscriptionStatus.PAST_DUE
  // An older subscription ending (say, after the owner subscribed again) does not undo the current one.
  if (existing?.stripeSubscriptionId && existing.stripeSubscriptionId !== subscription.id && !live) return

  const item = subscription.items?.data?.[0]
  const fields = {
    stripeCustomerId: idOf(subscription.customer),
    stripeSubscriptionId: subscription.id,
    stripePriceId: item?.price?.id ?? null,
    status,
    // Newer Stripe API versions keep the billing period on the subscription item.
    currentPeriodStart: toDate(subscription.current_period_start ?? item?.current_period_start),
    currentPeriodEnd: toDate(subscription.current_period_end ?? item?.current_period_end),
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
    pastDueSince: status === SubscriptionStatus.PAST_DUE ? (existing?.pastDueSince ?? now) : null,
    stripeLastEventId: event.id,
    stripeLastEventCreated: typeof event.created === 'number' ? event.created : null,
  }
  await prisma.subscription.upsert({
    where: { userId: ownerId },
    create: { userId: ownerId, plan: PlanType.UNLIMITED, ...fields },
    update: fields,
  })
}

/** Read the subscription fresh from Stripe, so events arriving out of order still leave the latest state. */
async function fetchSubscription(
  secretKey: string,
  id: string,
  fallback?: StripeSubscription
): Promise<StripeSubscription> {
  try {
    return await stripeRequest<StripeSubscription>(secretKey, 'GET', `/subscriptions/${encodeURIComponent(id)}`)
  } catch (error) {
    if (fallback && error instanceof StripeError && error.status === 404) return fallback
    throw error
  }
}

async function ownerForSubscription(subscription: StripeSubscription): Promise<string | null> {
  if (subscription.metadata?.ownerId) return subscription.metadata.ownerId
  const customerId = idOf(subscription.customer)
  const row = await prisma.subscription.findFirst({
    where: {
      OR: [{ stripeSubscriptionId: subscription.id }, ...(customerId ? [{ stripeCustomerId: customerId }] : [])],
    },
    select: { userId: true },
  })
  return row?.userId ?? null
}

export async function handleStripeEvent(event: StripeEvent, secretKey: string): Promise<void> {
  const object = event.data?.object ?? {}
  if (event.type === 'checkout.session.completed') {
    const subscriptionId = idOf(object.subscription)
    if (object.mode !== 'subscription' || !subscriptionId) return
    const subscription = await fetchSubscription(secretKey, subscriptionId)
    const metadata = object.metadata as Record<string, string> | undefined
    const ownerId =
      (typeof object.client_reference_id === 'string' && object.client_reference_id) ||
      metadata?.ownerId ||
      subscription.metadata?.ownerId
    await applyStripeSubscription(ownerId, subscription, event)
    // A driver may have joined while the owner was paying.
    if (ownerId) await syncDriverCount(ownerId)
    return
  }
  if (event.type.startsWith('customer.subscription.')) {
    const sent = object as unknown as StripeSubscription
    if (!sent.id) return
    const subscription = await fetchSubscription(secretKey, sent.id, sent)
    const ownerId = await ownerForSubscription(subscription)
    await applyStripeSubscription(ownerId, subscription, event)
    // Catches up if an earlier driver change could not reach Stripe.
    if (ownerId) await syncDriverCount(ownerId)
  }
}
