import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

jest.mock('@/components/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

import AppDirectoriesPage from '@/pages/settings/app-directories'
import StripeSettingsPage from '@/pages/settings/stripe'

/** Answers each request with the next body and remembers what was sent. */
function answers(...bodies: object[]) {
  const sent: { method: string; body: unknown }[] = []
  global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
    sent.push({ method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined })
    return { ok: true, status: 200, json: async () => bodies.shift() ?? {} }
  }) as unknown as typeof fetch
  return sent
}

describe('App directories page', () => {
  it('makes the sample account in one press and shows its sign-in', async () => {
    const reviewer = { email: 'reviewer@review.invalid', expiresAt: '2027-03-23T15:00:00Z' }
    const sent = answers({ reviewer: null, openAiCode: '' }, { reviewer, openAiCode: '', password: 'shown-once' })
    render(<AppDirectoriesPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Make sample account' }))
    expect(await screen.findByText('shown-once')).toBeInTheDocument()
    expect(screen.getByText(reviewer.email)).toBeInTheDocument()
    expect(sent.map((s) => s.method)).toEqual(['GET', 'POST'])
    expect(screen.getByRole('button', { name: 'Turn off' })).toBeInTheDocument()
  })
})

describe('Stripe page', () => {
  it('asks only for a key: the prices are really filled in, so what shows is what saves', async () => {
    const off = {
      secretKeySet: false,
      secretKeyHint: null,
      monthlyPrice: '',
      includedDrivers: '',
      extraDriverPrice: '',
      currency: 'usd',
      billingOn: false,
    }
    const sent = answers({ ...off, price: null }, { ...off, price: null })
    render(<StripeSettingsPage />)
    await userEvent.type(await screen.findByLabelText(/secret key/i), 'sk_test_abc')
    expect(screen.getByLabelText('Monthly price')).toHaveValue('29')
    expect(screen.getByLabelText('Drivers included')).toHaveValue('3')
    expect(screen.getByLabelText('Each extra driver')).toHaveValue('9')
    expect(screen.queryByText(/webhook/i)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() =>
      expect(sent[1]?.body).toEqual({
        stripeSecretKey: 'sk_test_abc',
        monthlyPrice: '29',
        includedDrivers: '3',
        extraDriverPrice: '9',
        currency: 'usd',
      })
    )
  })
})
