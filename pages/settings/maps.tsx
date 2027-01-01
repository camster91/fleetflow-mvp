import { useEffect, useState, type FormEvent } from 'react'
import Head from 'next/head'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { confirmAction, notify } from '../../services/notifications'

interface MapsSettings {
  keySet: boolean
  keyHint: string | null
}

/** The platform owner's page: one Google Maps key turns Best route on for every business. */
export default function MapsSettingsPage() {
  const [settings, setSettings] = useState<MapsSettings | null>(null)
  const [forbidden, setForbidden] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/settings/maps')
      .then(async (response) => {
        if (response.status === 403) return setForbidden(true)
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        setSettings(data)
      })
      .catch(() => setLoadError('Could not load this page. Try again.'))
  }, [])

  const send = async (init: RequestInit, done: string) => {
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/settings/maps', {
        headers: { 'Content-Type': 'application/json' },
        ...init,
      })
      const data = await response.json()
      if (!response.ok) return setError(data.error || 'Could not save.')
      setSettings(data)
      setApiKey('')
      notify.success(done)
    } catch {
      setError('Could not save. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    void send({ method: 'PUT', body: JSON.stringify({ apiKey }) }, 'Saved. Best route is on.')
  }

  const turnOff = async () => {
    const ok = await confirmAction('The saved key is removed. Routes already planned stay as they are.', 'Turn off?')
    if (ok) await send({ method: 'DELETE' }, 'Best route is off.')
  }

  return (
    <DashboardLayout>
      <Head>
        <title>Google Maps | Stopline</title>
      </Head>
      <PageHeader title="Google Maps" subtitle="Best route needs a Google Maps key. One key covers every business." />

      <div className="max-w-2xl space-y-6">
        {forbidden && <p className="text-slate-600">Only the Stopline owner can see this page.</p>}
        {loadError && (
          <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-red-700">
            {loadError}
          </p>
        )}
        {!settings && !forbidden && !loadError && <p className="text-slate-600">Loading…</p>}

        {settings && (
          <>
            <p
              className={`rounded-2xl px-4 py-3 ${settings.keySet ? 'bg-[#e2f8c8] text-deep' : 'bg-slate-100 text-slate-700'}`}
            >
              {settings.keySet
                ? 'Best route is on. Google charges you for each route planned, after its free monthly amount.'
                : 'Best route is off, and businesses don’t see it. Save a key to turn it on.'}
            </p>
            <form onSubmit={save} className="space-y-4 rounded-[22px] bg-tint p-5 sm:p-7" noValidate>
              <Input
                label="Google Maps key"
                type="password"
                autoComplete="off"
                fullWidth
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                helperText={`${settings.keySet ? `A key is saved${settings.keyHint ? ` (${settings.keyHint})` : ''}. ` : ''}In Google Cloud, turn on the Routes API, then make an API key that only works with it.`}
                error={error || undefined}
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" loading={saving} disabled={!apiKey.trim()}>
                  Save
                </Button>
                {settings.keySet && (
                  <Button variant="ghost" onClick={turnOff} disabled={saving}>
                    Turn off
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
