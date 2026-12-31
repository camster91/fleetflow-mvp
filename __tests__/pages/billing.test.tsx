import { render, screen } from '@testing-library/react'

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }))
jest.mock('@/components/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

import BillingPage from '@/pages/settings/billing'

const price = '$29 USD/month with 3 drivers, plus $9 for each extra driver'

function show(billing: object) {
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => billing })) as unknown as typeof fetch
  render(<BillingPage />)
}

it('says what the plan costs and what this team comes to during the trial', async () => {
  show({ state: 'trial', trialDaysLeft: 9, price, drivers: 5, monthlyTotal: '$47 USD/month', canManage: true })
  expect(await screen.findByText('Free trial: 9 days left')).toBeInTheDocument()
  expect(screen.getByText(/After that it’s \$29 USD\/month with 3 drivers, plus \$9/)).toHaveTextContent(
    'With your 5 drivers, that’s $47 USD/month.'
  )
  expect(screen.getByText(/it changes your next bill/)).toHaveTextContent('Office users are free.')
})

it('shows a subscribed business its own total', async () => {
  show({ state: 'active', price, drivers: 1, monthlyTotal: '$29 USD/month', canManage: true })
  expect(await screen.findByText('1 driver, $29 USD/month')).toBeInTheDocument()
})

it('says nothing about drivers or prices while billing is off', async () => {
  show({ state: 'off', price: null, canManage: true })
  expect(await screen.findByText('Free to use')).toBeInTheDocument()
  expect(screen.queryByText(/driver/i)).not.toBeInTheDocument()
})
