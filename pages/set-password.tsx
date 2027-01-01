import { useEffect, useState } from 'react'
import Link from 'next/link'
import { signIn } from '@/lib/session'
import { AuthLayout } from '../components/layouts/AuthLayout'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'

interface LinkInfo {
  kind: 'setup' | 'invite' | 'reset'
  email: string | null
  teamName: string | null
}

async function send(body: object) {
  const response = await fetch('/api/auth/set-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.')
  return data
}

export default function SetPasswordPage() {
  const [token, setToken] = useState('')
  const [info, setInfo] = useState<LinkInfo | null>(null)
  const [linkError, setLinkError] = useState('')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const value = window.location.hash.slice(1)
    if (!value) {
      setLinkError('This link is incomplete. Copy the whole link and try again.')
      return
    }
    setToken(value)
    send({ token: value })
      .then(setInfo)
      .catch((err: Error) => setLinkError(err.message))
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!info) return
    setLoading(true)
    setError('')
    try {
      const saved = await send({
        token,
        password,
        ...(info.kind === 'reset' ? {} : { name }),
        ...(info.kind === 'setup' ? { email } : {}),
      })
      const result = await signIn('credentials', { email: saved.email, password })
      // With two-factor on, or if sign-in fails, the login page takes over.
      window.location.assign(result.ok && !result.requiresTwoFactor ? '/dashboard' : '/auth/login')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  const heading =
    info?.kind === 'setup'
      ? 'Create your account'
      : info?.kind === 'invite'
        ? `Join ${info.teamName}`
        : 'Choose a new password'

  return (
    <AuthLayout>
      {linkError ? (
        <div role="alert">
          <h1 className="text-5xl font-bold leading-none tracking-[-0.045em]">This link doesn’t work</h1>
          <p className="mb-6 mt-3 text-lg text-slate-600">{linkError}</p>
          <Link href="/auth/login" className="font-semibold text-deep underline underline-offset-4">
            Go to sign in
          </Link>
        </div>
      ) : !info ? (
        <p role="status" className="text-lg text-slate-600">
          Checking your link…
        </p>
      ) : (
        <>
          <div className="mb-7">
            <h1 className="text-5xl font-bold leading-none tracking-[-0.045em]">{heading}</h1>
            {info.email && <p className="mt-3 text-lg text-slate-600">For {info.email}</p>}
          </div>
          <form onSubmit={submit} className="space-y-5">
            {error && (
              <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-medium text-late">
                {error}
              </p>
            )}
            {info.kind !== 'reset' && (
              <Input
                fullWidth
                label="Your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                required
              />
            )}
            {info.kind === 'setup' ? (
              <Input
                fullWidth
                label="Email address"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
              />
            ) : (
              // Tells password managers which account this password is for.
              <input type="hidden" autoComplete="username" value={info.email ?? ''} readOnly />
            )}
            <Input
              fullWidth
              label="Password"
              helperText="At least 10 characters."
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              required
            />
            <Button type="submit" variant="primary" fullWidth size="lg" loading={loading}>
              {info.kind === 'reset' ? 'Save password' : 'Create account'}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
