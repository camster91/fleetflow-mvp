import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { TeamRole } from '../types'

interface BillingSummary {
  state: string
  canManage: boolean
}

/**
 * A strip above every signed-in page when the free trial has ended without a subscription, or a payment
 * failed. Drivers never see it: their stops keep working either way.
 */
export function BillingBanner({ role }: { role: TeamRole | null }) {
  const [billing, setBilling] = useState<BillingSummary | null>(null)
  const show = !!role && role !== 'DRIVER'

  useEffect(() => {
    if (!show) return
    let active = true
    fetch('/api/billing')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active) setBilling(data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [show])

  if (!show || !billing) return null
  if (billing.state === 'ended') {
    return (
      <div
        role="status"
        className="-mx-5 -mt-6 mb-6 bg-amber-100 px-5 py-3.5 text-amber-950 lg:mx-0 lg:mt-0 lg:rounded-2xl"
      >
        {billing.canManage ? (
          <>
            <strong className="font-semibold">Your free trial has ended.</strong> Subscribe to add new deliveries again.
            Your data and your drivers’ current stops keep working.{' '}
            <Link href="/settings/billing" className="font-semibold underline">
              Subscribe
            </Link>
          </>
        ) : (
          <>
            <strong className="font-semibold">The free trial has ended.</strong> New deliveries can be added again once
            the business owner subscribes.
          </>
        )}
      </div>
    )
  }
  if (billing.state === 'past_due' && billing.canManage) {
    return (
      <div
        role="status"
        className="-mx-5 -mt-6 mb-6 bg-amber-100 px-5 py-3.5 text-amber-950 lg:mx-0 lg:mt-0 lg:rounded-2xl"
      >
        <strong className="font-semibold">Your last payment didn’t go through.</strong> Update your card so nothing
        stops.{' '}
        <Link href="/settings/billing" className="font-semibold underline">
          Manage billing
        </Link>
      </div>
    )
  }
  return null
}
