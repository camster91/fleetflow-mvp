import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Head from 'next/head'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Input, Select } from '../../components/ui/Input'
import { confirmAction, notify } from '../../services/notifications'

interface StripeSettings {
  secretKeySet: boolean
  secretKeyHint: string | null
  monthlyPrice: string
  includedDrivers: string
  extraDriverPrice: string
  currency: string
  price: string | null
  billingOn: boolean
}

/** Stopline's plan. Really filled in until one is saved, so what the page shows is what Save sends. */
const STARTING_PLAN = { monthlyPrice: '29', includedDrivers: '3', extraDriverPrice: '9' }

const CURRENCIES = ['usd', 'cad', 'eur', 'gbp', 'aud']

/**
 * The platform owner's page: one Stripe key and the monthly plan that every business's checkout uses.
 * Saved in the app (encrypted), not in Cloudflare. Stopline sets up the rest in Stripe on save.
 */
export default function StripeSettingsPage() {
  const [settings, setSettings] = useState<StripeSettings | null>(null)
  const [forbidden, setForbidden] = useState(false)
  const [form, setForm] = useState({ stripeSecretKey: '', ...STARTING_PLAN, currency: 'usd' })
  const [error, setError] = useState<{ message: string; field?: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const show = useCallback((data: StripeSettings) => {
    setSettings(data)
    setForm({
      stripeSecretKey: '',
      monthlyPrice: data.monthlyPrice || STARTING_PLAN.monthlyPrice,
      includedDrivers: data.includedDrivers || STARTING_PLAN.includedDrivers,
      extraDriverPrice: data.extraDriverPrice || STARTING_PLAN.extraDriverPrice,
      currency: data.currency,
    })
  }, [])

  useEffect(() => {
    fetch('/api/billing/stripe-settings')
      .then(async (response) => {
        if (response.status === 403) return setForbidden(true)
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Could not load the Stripe settings.')
        show(data)
      })
      .catch((err: Error) => setError({ message: err.message }))
  }, [show])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const response = await fetch('/api/billing/stripe-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await response.json()
      if (!response.ok) return setError({ message: data.error || 'Could not save.', field: data.field })
      show(data)
      notify.success(data.billingOn ? 'Saved. Billing is on.' : 'Saved.')
    } catch {
      setError({ message: 'Could not save. Check your connection and try again.' })
    } finally {
      setSaving(false)
    }
  }

  const turnOff = async () => {
    const ok = await confirmAction(
      'The saved key and price are removed and nothing is blocked. Existing Stripe subscriptions keep billing in Stripe until you cancel them there.',
      'Turn billing off?'
    )
    if (!ok) return
    const response = await fetch('/api/billing/stripe-settings', { method: 'DELETE' })
    if (!response.ok) return setError({ message: 'Could not turn billing off. Try again.' })
    show(await response.json())
    notify.success('Billing is off.')
  }

  const fieldError = (field: string) => (error?.field === field ? error.message : undefined)

  return (
    <DashboardLayout>
      <Head>
        <title>Stripe | Stopline</title>
      </Head>
      <PageHeader title="Stripe" subtitle="The paid plan every business moves to after its 14-day free trial." />

      <div className="max-w-2xl space-y-6">
        {forbidden && <p className="text-sm text-slate-600">Only the Stopline owner can see this page.</p>}
        {error && !error.field && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error.message}
          </p>
        )}
        {!settings && !forbidden && !error && <p className="text-sm text-slate-600">Loading…</p>}

        {settings && (
          <>
            <p
              className={`rounded-lg px-4 py-3 text-sm ${settings.billingOn ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-100 text-slate-700'}`}
            >
              {settings.billingOn
                ? `Billing is on. New businesses get 14 days free, then ${settings.price}.`
                : settings.secretKeySet
                  ? 'Billing is off, so nothing is blocked. Your Stripe key is saved. Check the prices below and save to turn billing on.'
                  : 'Billing is off, so nothing is blocked. Save your Stripe key and prices to turn it on. Stopline sets up the rest in Stripe for you.'}
            </p>

            <form onSubmit={save} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5" noValidate>
              <Input
                label="Secret key"
                type="password"
                autoComplete="off"
                fullWidth
                value={form.stripeSecretKey}
                onChange={(e) => setForm({ ...form, stripeSecretKey: e.target.value })}
                placeholder={settings.secretKeyHint ? `Saved (${settings.secretKeyHint})` : 'sk_live_…'}
                helperText={
                  settings.secretKeySet
                    ? 'Leave blank to keep the saved key.'
                    : 'In Stripe, open Developers > API keys and copy the secret key.'
                }
                error={fieldError('stripeSecretKey')}
              />
              <div className="flex gap-3">
                <Input
                  label="Monthly price"
                  inputMode="decimal"
                  className="flex-1"
                  fullWidth
                  value={form.monthlyPrice}
                  onChange={(e) => setForm({ ...form, monthlyPrice: e.target.value })}
                  helperText="Per business. Changing prices applies to new subscriptions."
                  error={fieldError('monthlyPrice')}
                />
                <Select
                  label="Currency"
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  options={Array.from(new Set([...CURRENCIES, form.currency])).map((code) => ({
                    value: code,
                    label: code.toUpperCase(),
                  }))}
                  error={fieldError('currency')}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Drivers included"
                  inputMode="numeric"
                  fullWidth
                  value={form.includedDrivers}
                  onChange={(e) => setForm({ ...form, includedDrivers: e.target.value })}
                  helperText="Office users are always free."
                  error={fieldError('includedDrivers')}
                />
                <Input
                  label="Each extra driver"
                  inputMode="decimal"
                  fullWidth
                  value={form.extraDriverPrice}
                  onChange={(e) => setForm({ ...form, extraDriverPrice: e.target.value })}
                  helperText="Per driver, per month."
                  error={fieldError('extraDriverPrice')}
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" loading={saving}>
                  Save
                </Button>
                {settings.secretKeySet && (
                  <Button variant="ghost" onClick={turnOff} disabled={saving}>
                    Turn billing off
                  </Button>
                )}
              </div>
            </form>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
