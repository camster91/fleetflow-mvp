import { useCallback, useEffect, useState } from 'react'
import Head from 'next/head'
import { Bot, Check, Copy, Unplug } from 'lucide-react'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { confirmAction } from '../../services/notifications'

interface Connection {
  id: string
  name: string
  connectedAt: string
}

const STEPS = [
  {
    app: 'Claude',
    text: 'Settings > Connectors > Add custom connector. Paste the address, then click Connect.',
  },
  {
    app: 'ChatGPT',
    text: 'Settings > Apps & Connectors > Create (developer mode). Paste the address, then click Connect.',
  },
  {
    app: 'Other AI apps',
    text: 'Add a remote MCP server with this address.',
  },
]

/** Shows the MCP address to paste into an AI app, and the apps already connected. */
export default function ConnectAiPage() {
  const [address, setAddress] = useState('')
  const [copied, setCopied] = useState(false)
  const [connections, setConnections] = useState<Connection[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/oauth/connections')
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load connected apps.')
      setConnections(data.connections)
    } catch (err) {
      setError((err as Error).message)
      setConnections([])
    }
  }, [])

  useEffect(() => {
    setAddress(`${window.location.origin}/mcp`)
    load()
  }, [load])

  const copy = async () => {
    await navigator.clipboard.writeText(address)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const disconnect = async (connection: Connection) => {
    const ok = await confirmAction(
      `${connection.name} will lose access to Stopline right away. You can connect it again later.`,
      'Disconnect this app?'
    )
    if (!ok) return
    const response = await fetch('/api/oauth/connections', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: connection.id }),
    })
    if (!response.ok) {
      setError('Could not disconnect. Try again.')
      return
    }
    setConnections((list) => (list ?? []).filter((c) => c.id !== connection.id))
  }

  return (
    <DashboardLayout>
      <Head>
        <title>Connect AI | Stopline</title>
      </Head>
      <PageHeader
        title="Connect AI"
        subtitle="Use Stopline from Claude, ChatGPT or any AI app that supports MCP. Ask it to plan deliveries, assign drivers or check what is late."
      />

      <div className="max-w-2xl space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Your Stopline address for AI apps</h2>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <code className="flex-1 break-all rounded-lg bg-slate-100 px-3 py-2.5 text-sm text-slate-800">
              {address}
            </code>
            <Button
              variant="outline"
              onClick={copy}
              iconLeft={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <ol className="mt-5 space-y-3">
            {STEPS.map((step) => (
              <li key={step.app} className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">{step.app}:</span> {step.text}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-slate-600">
            You’ll sign in to Stopline and pick a workspace. The AI can do what you can do, and asks before deleting
            anything.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Connected apps</h2>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {connections === null && <p className="mt-3 text-sm text-slate-600">Loading…</p>}
          {connections?.length === 0 && !error && (
            <div className="mt-3 flex items-center gap-3 text-sm text-slate-600">
              <Bot className="h-5 w-5 text-slate-400" aria-hidden="true" />
              No AI apps yet. Paste the address above into one to get started.
            </div>
          )}
          {connections && connections.length > 0 && (
            <ul className="mt-3 divide-y divide-slate-100">
              {connections.map((connection) => (
                <li key={connection.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{connection.name}</p>
                    <p className="text-xs text-slate-500">
                      Connected {new Date(connection.connectedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => disconnect(connection)}
                    iconLeft={<Unplug className="h-4 w-4" />}
                  >
                    Disconnect
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </DashboardLayout>
  )
}
