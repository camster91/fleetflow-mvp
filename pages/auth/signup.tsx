import { useState } from 'react'
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
import { AlertCircle } from 'lucide-react'
import { AuthLayout } from '../../components/layouts/AuthLayout'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { planLine } from '../../lib/planLine'

interface SignUpProps {
  /** The monthly price the platform owner saved, e.g. "$29 USD/month"; null until billing is set up. */
  price?: string | null
}

export const getServerSideProps: GetServerSideProps<SignUpProps> = async () => {
  // Loaded here so the page itself stays free of server code.
  const { publicPriceLabel } = await import('../../lib/billing')
  return { props: { price: await publicPriceLabel() } }
}

/** A new business makes its own account and workspace, then lands on the dashboard as its owner. */
export default function SignUpPage({ price = null }: SignUpProps) {
  const [form, setForm] = useState({ name: '', email: '', password: '', company: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value }),
  })

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, email: form.email.trim() }),
      })
      // A full navigation lets the session provider start with the new cookie.
      if (response.ok) return window.location.assign('/dashboard')
      const body = await response.json().catch(() => ({}))
      setError(body.message || body.error || 'Your account could not be created. Please try again.')
    } catch {
      setError('Could not connect. Please try again.')
    }
    setLoading(false)
  }

  return (
    <AuthLayout title="Get started" subtitle="Set up your delivery team in a minute">
      <Head>
        <title>Create your account | Stopline</title>
      </Head>
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold text-slate-900">Create your account</h2>
        <p className="mt-2 text-sm text-slate-600">{planLine(price)}</p>
      </div>

      <form onSubmit={submit} className="space-y-5">
        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start space-x-3">
            <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}
        <Input fullWidth label="Your name" {...field('name')} autoComplete="name" maxLength={100} required />
        <Input
          fullWidth
          label="Business name"
          {...field('company')}
          autoComplete="organization"
          minLength={2}
          maxLength={80}
          required
        />
        <Input fullWidth label="Email address" type="email" {...field('email')} autoComplete="username" required />
        <Input
          fullWidth
          label="Password (at least 10 characters)"
          type="password"
          {...field('password')}
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
        />
        <Button type="submit" variant="primary" fullWidth size="lg" loading={loading}>
          Create account
        </Button>
        <p className="text-center text-sm text-slate-600">
          By creating an account, you agree to our{' '}
          <Link href="/terms" className="font-semibold text-emerald-800 hover:underline">
            Terms
          </Link>
          . Our{' '}
          <Link href="/privacy" className="font-semibold text-emerald-800 hover:underline">
            Privacy
          </Link>{' '}
          page says how we handle your data.
        </p>
      </form>

      <p className="mt-8 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link href="/auth/login" className="font-semibold text-emerald-800 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
