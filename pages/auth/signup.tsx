import { useState } from 'react'
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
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
    <AuthLayout>
      <Head>
        <title>Create your account | Stopline</title>
      </Head>
      <h1 className="text-5xl font-bold leading-none tracking-[-0.045em]">Create your account</h1>
      <p className="mb-7 mt-3 text-lg text-slate-600">{planLine(price)}</p>

      <form onSubmit={submit} className="space-y-5">
        {error && (
          <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-medium text-late">
            {error}
          </p>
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
          label="Password"
          helperText="At least 10 characters."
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
        <p className="text-slate-600">
          By creating an account, you agree to our{' '}
          <Link href="/terms" className="font-semibold text-deep underline underline-offset-4">
            Terms
          </Link>
          . Our{' '}
          <Link href="/privacy" className="font-semibold text-deep underline underline-offset-4">
            Privacy
          </Link>{' '}
          page says how we handle your data.
        </p>
      </form>

      <p className="mt-8 text-lg text-slate-600">
        Already have an account?{' '}
        <Link href="/auth/login" className="font-semibold text-deep underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
