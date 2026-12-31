import { useCallback, useEffect, useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { CreditCard } from 'lucide-react'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'

interface Billing {
  state: 'off' | 'free' | 'trial' | 'active' | 'past_due' | 'ended'
  /** "$29 USD/month with 3 drivers, plus $9 for each extra driver" */
  price: string | null
  /** Drivers this business has now, and what that comes to a month. */
  drivers?: number
  monthlyTotal?: string
  trialEndsAt: string | null
  trialDaysLeft: number | null
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  hasStripeCustomer: boolean
  canManage: boolean
}

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : ''

/** "With your 5 drivers, that's $47 USD/month." */
const totalNow = ({ drivers, monthlyTotal }: Billing) =>
  monthlyTotal ? ` With your ${drivers === 1 ? '1 driver' : `${drivers} drivers`}, that’s ${monthlyTotal}.` : ''

/** What the plan means for this business, in a sentence or two. */
function summary(billing: Billing): { title: string; detail: string } {
  switch (billing.state) {
    case 'off':
      return { title: 'Free to use', detail: 'Stopline has no paid plan turned on yet, so there is nothing to pay.' }
    case 'free':
      return { title: 'Free', detail: 'This business is not billed.' }
    case 'trial': {
      const days = billing.trialDaysLeft === 1 ? '1 day' : `${billing.trialDaysLeft} days`
      return {
        title: `Free trial: ${days} left`,
        detail: `Your trial ends on ${day(billing.trialEndsAt)}.${billing.price ? ` After that it's ${billing.price}.${totalNow(billing)}` : ''} Subscribe any time; you keep the rest of your free days.`,
      }
    }
    case 'active':
      return {
        title: 'Subscribed',
        detail: [
          billing.monthlyTotal &&
            `${billing.drivers === 1 ? '1 driver' : `${billing.drivers} drivers`}, ${billing.monthlyTotal}`,
          billing.currentPeriodEnd
            ? billing.cancelAtPeriodEnd
              ? `Your plan ends on ${day(billing.currentPeriodEnd)}.`
              : `Renews on ${day(billing.currentPeriodEnd)}.`
            : '',
        ]
          .filter(Boolean)
          .join(' · '),
      }
    case 'past_due':
      return {
        title: 'Payment didn’t go through',
        detail: 'Stripe will try again. Update your card so nothing stops.',
      }
    case 'ended':
      return {
        title: 'Your free trial has ended',
        detail: `Subscribe to add new deliveries again${billing.price ? `, for ${billing.price}` : ''}.${totalNow(billing)} Your data and your drivers’ current stops keep working.`,
      }
  }
}

/** Settings > Billing: the business owner's plan, with Subscribe (Stripe Checkout) and Manage (Stripe portal). */
export default function BillingPage() {
  const router = useRouter()
  const justSubscribed = router.query.checkout === 'done'
  const [billing, setBilling] = useState<Billing | null>(null)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState<'checkout' | 'portal' | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/billing')
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load billing.')
      setBilling(data)
      return data as Billing
    } catch (err) {
      setError((err as Error).message)
      return null
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    let tries = 0
    // Stripe tells us about a new subscription a few seconds after checkout, so check again briefly.
    const check = async () => {
      const data = await load()
      if (cancelled || !justSubscribed || data?.state === 'active' || ++tries >= 6) return
      setTimeout(check, 2000)
    }
    check()
    return () => {
      cancelled = true
    }
  }, [load, justSubscribed])

  const open = async (target: 'checkout' | 'portal') => {
    setError('')
    setOpening(target)
    try {
      const response = await fetch(`/api/billing/${target}`, { method: 'POST' })
      const data = await response.json()
      if (!response.ok || !data.url) throw new Error(data.error || 'Could not open Stripe. Try again.')
      window.location.assign(data.url)
    } catch (err) {
      setError((err as Error).message)
      setOpening(null)
    }
  }

  const text = billing ? summary(billing) : null
  const canSubscribe = billing?.canManage && ['trial', 'ended'].includes(billing.state)
  const canOpenPortal =
    billing?.canManage && billing.hasStripeCustomer && ['active', 'past_due', 'ended', 'trial'].includes(billing.state)

  return (
    <DashboardLayout>
      <Head>
        <title>Billing | Stopline</title>
      </Head>
      <PageHeader title="Billing" subtitle="Your Stopline plan." />

      <div className="max-w-2xl space-y-4">
        {justSubscribed && billing?.state !== 'active' && (
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            Thanks! Stripe is confirming your subscription. This page updates in a few seconds.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          {!billing && !error && <p className="text-sm text-slate-600">Loading…</p>}
          {billing && text && (
            <>
              <div className="flex items-start gap-3">
                <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{text.title}</h2>
                  {text.detail && <p className="mt-1 text-sm text-slate-600">{text.detail}</p>}
                  {billing.monthlyTotal && (
                    <p className="mt-3 text-sm text-slate-600">
                      A driver counts once they join your team. Add or remove drivers any time: it changes your next
                      bill, never the month you’re in. Office users are free.
                    </p>
                  )}
                </div>
              </div>

              {billing.canManage
                ? (canSubscribe || canOpenPortal) && (
                    <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                      {canSubscribe && (
                        <Button onClick={() => open('checkout')} loading={opening === 'checkout'} disabled={!!opening}>
                          Subscribe
                        </Button>
                      )}
                      {canOpenPortal && (
                        <Button
                          variant="outline"
                          onClick={() => open('portal')}
                          loading={opening === 'portal'}
                          disabled={!!opening}
                        >
                          Manage billing
                        </Button>
                      )}
                    </div>
                  )
                : billing.state !== 'off' &&
                  billing.state !== 'free' && (
                    <p className="mt-4 text-sm text-slate-600">Only the business owner can change billing.</p>
                  )}
            </>
          )}
        </section>
      </div>
    </DashboardLayout>
  )
}
