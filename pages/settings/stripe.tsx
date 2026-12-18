import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Head from 'next/head'
import { Check, Copy } from 'lucide-react'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Input, Select } from '../../components/ui/Input'
import { confirmAction, notify } from '../../services/notifications'

interface StripeSettings {
  secretKeySet: boolean
  secretKeyHint: string | null
  webhookSecretSet: boolean
  monthlyPrice: string
  currency: string
  price: string | null
  billingOn: boolean
  webhookUrl: string
}

const CURRENCIES = ['usd', 'cad', 'eur', 'gbp', 'aud']
const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
]

/**
 * The platform owner's page: the Stripe keys and monthly price that every business's checkout uses.
 * Saved in the app (encrypted), not in Cloudflare. Billing is off until all three are saved.
 */
export default function StripeSettingsPage() {
  const [settings, setSettings] = useState<StripeSettings | null>(null)
  const [forbidden, setForbidden] = useState(false)
  const [form, setForm] = useState({ stripeSecretKey: '', webhookSecret: '', monthlyPrice: '', currency: 'usd' })
  const [error, setError] = useState<{ message: string; field?: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)

  const show = useCallback((data: StripeSettings) => {
    setSettings(data)
    setForm({ stripeSecretKey: '', webhookSecret: '', monthlyPrice: data.monthlyPrice, currency: data.currency })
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
      'The saved keys and price are removed and nothing is blocked. Existing Stripe subscriptions keep billing in Stripe until you cancel them there.',
      'Turn billing off?'
    )
    if (!ok) return
    const response = await fetch('/api/billing/stripe-settings', { method: 'DELETE' })
    if (!response.ok) return setError({ message: 'Could not turn billing off. Try again.' })
    show(await response.json())
    notify.success('Billing is off.')
  }

  const copy = async () => {
    if (!settings) return
    await navigator.clipboard.writeText(settings.webhookUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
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
                : 'Billing is off, so nothing is blocked. Save the secret key, the webhook signing secret and a price to turn it on.'}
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
                  settings.secretKeySet ? 'Leave blank to keep the saved key.' : 'Stripe > Developers > API keys.'
                }
                error={fieldError('stripeSecretKey')}
              />
              <Input
                label="Webhook signing secret"
                type="password"
                autoComplete="off"
                fullWidth
                value={form.webhookSecret}
                onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })}
                placeholder={settings.webhookSecretSet ? 'Saved' : 'whsec_…'}
                helperText={
                  settings.webhookSecretSet
                    ? 'Leave blank to keep the saved secret.'
                    : 'Shown after you add the webhook below.'
                }
                error={fieldError('webhookSecret')}
              />
              <div className="flex gap-3">
                <Input
                  label="Monthly price"
                  inputMode="decimal"
                  className="flex-1"
                  fullWidth
                  value={form.monthlyPrice}
                  onChange={(e) => setForm({ ...form, monthlyPrice: e.target.value })}
                  placeholder="29"
                  helperText="Per business, per month. Changing it applies to new subscriptions."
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
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" loading={saving}>
                  Save
                </Button>
                {(settings.secretKeySet || settings.webhookSecretSet) && (
                  <Button variant="ghost" onClick={turnOff} disabled={saving}>
                    Turn billing off
                  </Button>
                )}
              </div>
            </form>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Set up the webhook in Stripe</h2>
              <p className="mt-1 text-sm text-slate-600">
                It tells Stopline when a business subscribes, pays late or cancels. In Stripe, go to Developers &gt;
                Webhooks, add this address, and pick these events:
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <code className="flex-1 break-all rounded-lg bg-slate-100 px-3 py-2.5 text-sm text-slate-800">
                  {settings.webhookUrl}
                </code>
                <Button
                  variant="outline"
                  onClick={copy}
                  iconLeft={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                >
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-slate-700">
                {WEBHOOK_EVENTS.map((name) => (
                  <li key={name}>
                    <code>{name}</code>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-slate-600">
                Also save your customer portal settings in Stripe (Settings &gt; Billing &gt; Customer portal) so owners
                can change their card or cancel from Manage billing.
              </p>
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
