import { useEffect, useState } from 'react'
import Head from 'next/head'
import { Bot, Check } from 'lucide-react'
import { AuthLayout } from '../../components/layouts/AuthLayout'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Input'

interface PendingConnection {
  handle: string
  clientName: string
  clientDomain: string | null
  redirectHost: string
  redirectIsLoopback: boolean
  workspaces: Array<{ id: string; name: string; role: string }>
}

const CAN_DO = [
  'See and plan deliveries, and send drivers their stops',
  'Add and update vehicles, maintenance and clients',
  'Invite your team and change their roles',
]

/** The page an AI app (Claude, ChatGPT) sends you to when you connect it to Stopline. */
export default function AuthorizeAiApp() {
  const [pending, setPending] = useState<PendingConnection | null>(null)
  const [teamId, setTeamId] = useState('')
  const [error, setError] = useState('')
  const [approving, setApproving] = useState(false)

  useEffect(() => {
    const search = window.location.search
    fetch(`/api/oauth/request?q=${encodeURIComponent(search)}`)
      .then(async (response) => {
        if (response.status === 401) {
          const back = `${window.location.pathname}${search}`
          window.location.replace(`/auth/login?callbackUrl=${encodeURIComponent(back)}`)
          return
        }
        const data = await response.json()
        if (!response.ok && data.redirectTo) {
          window.location.replace(data.redirectTo)
          return
        }
        if (!response.ok) throw new Error(data.error || 'Something went wrong. Start again from your AI app.')
        setPending(data)
        setTeamId(data.workspaces[0]?.id ?? '')
      })
      .catch((err: Error) => setError(err.message))
  }, [])

  const decide = async (approve: boolean) => {
    if (!pending) return
    setApproving(true)
    setError('')
    try {
      const response = await fetch('/api/oauth/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: window.location.search, handle: pending.handle, teamId, approve }),
      })
      const data = await response.json()
      if (data.redirectTo) {
        window.location.assign(data.redirectTo)
        return
      }
      throw new Error(data.error || 'Could not connect. Start again from your AI app.')
    } catch (err) {
      setError((err as Error).message)
      setApproving(false)
    }
  }

  return (
    <AuthLayout title="Connect an AI app" subtitle="Run Stopline from Claude, ChatGPT or another AI app.">
      <Head>
        <title>Connect an AI app | Stopline</title>
      </Head>
      <div className="w-full max-w-md">
        {!pending && !error && <p className="text-center text-slate-600">Loading…</p>}

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {pending && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                <Bot className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-semibold text-slate-900">Let {pending.clientName} use your Stopline?</h2>
            </div>

            <p className="text-sm text-slate-600">
              {pending.clientDomain ? (
                <>
                  Published by <strong className="text-slate-900">{pending.clientDomain}</strong>.{' '}
                </>
              ) : null}
              Access goes to <strong className="text-slate-900">{pending.redirectHost}</strong>.
            </p>
            {pending.redirectIsLoopback && (
              <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                This sends access to an app on your computer. Only continue if you just started connecting from it.
              </div>
            )}

            <div>
              <p className="text-sm text-slate-700">It will be able to do anything you can do in the app, such as:</p>
              <ul className="mt-3 space-y-2">
                {CAN_DO.map((item) => (
                  <li key={item} className="flex gap-2 text-sm text-slate-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-slate-600">
                It asks you before deleting anything. It can’t change your password or two-step sign-in.
              </p>
            </div>

            {pending.workspaces.length > 1 && (
              <Select
                label="Workspace"
                value={teamId}
                onChange={(event) => setTeamId(event.target.value)}
                options={pending.workspaces.map((w) => ({ value: w.id, label: w.name }))}
                fullWidth
              />
            )}

            <p className="text-xs text-slate-500">
              Your business records are sent to the AI company under your own account with them. You can disconnect any
              time in Settings, under Connect AI.
            </p>

            <div className="flex flex-col gap-3">
              <Button onClick={() => decide(true)} loading={approving} fullWidth>
                Connect
              </Button>
              <Button variant="ghost" onClick={() => decide(false)} disabled={approving} fullWidth>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}
