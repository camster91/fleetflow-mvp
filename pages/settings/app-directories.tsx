import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Head from 'next/head'
import { Check, Copy } from 'lucide-react'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { confirmAction, notify } from '../../services/notifications'

interface Directories {
  reviewer: { email: string; expiresAt: string } | null
  openAiCode: string
  /** Only in the answer to making the account. */
  password?: string
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-sm text-slate-600">{label}</span>
      <code className="flex-1 break-all rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800">{value}</code>
      <Button
        variant="outline"
        size="sm"
        onClick={copy}
        aria-label={`Copy ${label.toLowerCase()}`}
        iconLeft={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  )
}

/** The platform owner's page for listing Stopline in Claude's and ChatGPT's app directories. */
export default function AppDirectoriesPage() {
  const [data, setData] = useState<Directories | null>(null)
  const [forbidden, setForbidden] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const show = useCallback((next: Directories) => {
    setData(next)
    setCode(next.openAiCode)
  }, [])

  useEffect(() => {
    fetch('/api/settings/app-directories')
      .then(async (response) => {
        if (response.status === 403) return setForbidden(true)
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Could not load this page.')
        show(body)
      })
      .catch((err: Error) => setError(err.message))
  }, [show])

  const send = async (method: 'POST' | 'PUT' | 'DELETE', body?: object): Promise<boolean> => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/settings/app-directories', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'That did not work. Try again.')
      show(result)
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const make = async () => {
    if (
      data?.reviewer &&
      !(await confirmAction('The old password stops working and the sample data starts over.', 'Make a new password?'))
    )
      return
    await send('POST')
  }

  const turnOff = async () => {
    if (!(await confirmAction('Reviewers can no longer sign in. The sample business is deleted.', 'Turn it off?')))
      return
    if (await send('DELETE')) notify.success('The sample account is off.')
  }

  const saveCode = async (event: FormEvent) => {
    event.preventDefault()
    if (await send('PUT', { openAiCode: code })) notify.success('Saved.')
  }

  return (
    <DashboardLayout>
      <Head>
        <title>App directories | Stopline</title>
      </Head>
      <PageHeader title="App directories" subtitle="Get Stopline listed inside Claude and ChatGPT." />

      <div className="max-w-2xl space-y-6">
        {forbidden && <p className="text-sm text-slate-600">Only the Stopline owner can see this page.</p>}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {!data && !forbidden && !error && <p className="text-sm text-slate-600">Loading…</p>}

        {data && (
          <>
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Sample account for reviewers</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Reviewers sign in to this to try Stopline. It has made-up deliveries and can’t see any real business.
                </p>
              </div>
              {data.reviewer && (
                <p className="text-sm text-slate-700">
                  On until {new Date(data.reviewer.expiresAt).toLocaleDateString(undefined, { dateStyle: 'long' })}.
                </p>
              )}
              {data.reviewer && data.password && (
                <div className="space-y-2">
                  <CopyRow label="Email" value={data.reviewer.email} />
                  <CopyRow label="Password" value={data.password} />
                  <p className="text-sm font-medium text-slate-900">
                    Copy the password now. It is shown only this once.
                  </p>
                </div>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant={data.reviewer ? 'outline' : 'primary'} onClick={make} loading={busy}>
                  {data.reviewer ? 'Make a new password' : 'Make sample account'}
                </Button>
                {data.reviewer && (
                  <Button variant="ghost" onClick={turnOff} disabled={busy}>
                    Turn off
                  </Button>
                )}
              </div>
            </section>

            <form onSubmit={saveCode} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5" noValidate>
              <Input
                label="ChatGPT domain code"
                fullWidth
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                helperText="OpenAI shows this code when you submit Stopline. Paste it here and Stopline shows it to them."
              />
              <Button type="submit" variant="outline" disabled={busy || code.trim() === data.openAiCode}>
                Save code
              </Button>
            </form>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
