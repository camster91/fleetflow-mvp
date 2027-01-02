import { useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { signIn } from '@/lib/session'
import { safeCallbackPath } from '@/lib/safeRedirect'
import { SUPPORT_EMAIL } from '@/lib/support'
import { ArrowLeft } from 'lucide-react'
import { AuthLayout } from '../../components/layouts/AuthLayout'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'

export default function LoginPage() {
  const router = useRouter()
  const [needsCode, setNeedsCode] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const finish = () => {
    // Same-site paths only: a crafted link must not redirect off-site or run a javascript: URL. A full
    // navigation lets the session provider start with the new cookie.
    window.location.assign(safeCallbackPath(router.query.callbackUrl))
  }

  const submitPassword = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    const result = await signIn('credentials', { email: email.trim(), password })
    if (result.error) {
      setError(result.error)
      setLoading(false)
    } else if (result.requiresTwoFactor) {
      setNeedsCode(true)
      setLoading(false)
    } else {
      finish()
    }
  }

  const submitCode = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/auth/2fa/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      })
      if (response.ok) return finish()
      setError((await response.json()).error || 'That code did not work')
    } catch {
      setError('Could not connect. Please try again.')
    }
    setLoading(false)
  }

  return (
    <AuthLayout>
      <Head>
        <title>Sign in | Stopline</title>
      </Head>
      <h1 className="mb-7 text-5xl font-bold leading-none tracking-[-0.045em]">
        {needsCode ? 'One more step' : 'Sign in'}
      </h1>

      <form onSubmit={needsCode ? submitCode : submitPassword} className="space-y-5">
        {error && (
          <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-medium text-late">
            {error}
          </p>
        )}

        {needsCode ? (
          <Input
            fullWidth
            key="code"
            label="Authenticator or backup code"
            helperText="Six digits from the app, or one of the backup codes you saved."
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="one-time-code"
            required
          />
        ) : (
          <>
            <Input
              fullWidth
              label="Email address"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
            <Input
              fullWidth
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </>
        )}

        <Button type="submit" variant="primary" fullWidth size="lg" loading={loading}>
          {needsCode ? 'Verify and sign in' : 'Sign in'}
        </Button>

        {needsCode && (
          <button
            type="button"
            onClick={() => {
              setNeedsCode(false)
              setCode('')
              setError('')
            }}
            className="flex items-center text-sm text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> Start over
          </button>
        )}
      </form>

      <p className="mt-8 text-lg text-slate-600">
        New to Stopline?{' '}
        <Link href="/auth/signup" className="font-semibold text-deep underline underline-offset-4">
          Create an account
        </Link>
      </p>
      <p className="mt-3 text-slate-500">
        Joining a team or forgot your password? Ask your team’s owner for a link. If you’re the owner, email{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-deep underline underline-offset-4">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </AuthLayout>
  )
}
