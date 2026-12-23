import { useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { signIn } from '@/lib/session'
import { safeCallbackPath } from '@/lib/safeRedirect'
import { SUPPORT_EMAIL } from '@/lib/support'
import { AlertCircle, ArrowLeft, Lock, Mail } from 'lucide-react'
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
    <AuthLayout title="Welcome Back" subtitle="Sign in to manage your fleet operations">
      <Head>
        <title>Sign in | Stopline</title>
      </Head>
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold text-slate-900">
          {needsCode ? 'Two-factor authentication' : 'Sign in to your account'}
        </h2>
        {needsCode && (
          <p className="mt-2 text-sm text-slate-600">Enter the code from your authenticator app or a backup code.</p>
        )}
      </div>

      <form onSubmit={needsCode ? submitCode : submitPassword} className="space-y-5">
        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start space-x-3">
            <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {needsCode ? (
          <Input
            fullWidth
            key="code"
            label="Authenticator or backup code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="123456 or 1234-5678-9012"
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
              leftIcon={<Mail className="h-5 w-5" />}
              autoComplete="username"
              required
            />
            <Input
              fullWidth
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              leftIcon={<Lock className="h-5 w-5" />}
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

      <p className="mt-8 text-center text-sm text-slate-600">
        New to Stopline?{' '}
        <Link href="/auth/signup" className="font-semibold text-emerald-800 hover:underline">
          Create an account
        </Link>
      </p>
      <p className="mt-3 text-center text-xs text-slate-500">
        Joining a team or forgot your password? Ask your team’s owner for a link. If you’re the owner, email{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-emerald-800 hover:underline">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </AuthLayout>
  )
}
