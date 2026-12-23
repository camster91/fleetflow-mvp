import { fireEvent, render, screen } from '@testing-library/react'
import LoginPage from '../../pages/auth/login'

const mockSignIn = jest.fn()
jest.mock('@/lib/session', () => ({ signIn: (...args: unknown[]) => mockSignIn(...args) }))
jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }))

function submit() {
  render(<LoginPage />)
  fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: 'a@example.test' } })
  fireEvent.change(screen.getByLabelText(/Password/), { target: { value: 'a good long password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

test('shows why sign-in failed', async () => {
  mockSignIn.mockResolvedValue({ error: 'Wrong email or password.' })
  submit()
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.')
  expect(mockSignIn).toHaveBeenCalledWith('credentials', { email: 'a@example.test', password: 'a good long password' })
})

test('asks for the authenticator code when two-factor is on', async () => {
  mockSignIn.mockResolvedValue({ error: null, ok: true, requiresTwoFactor: true })
  submit()
  expect(await screen.findByLabelText(/Authenticator or backup code/)).toBeInTheDocument()
  expect(screen.queryByLabelText(/Password/)).not.toBeInTheDocument()
})

test('tells an owner who forgot the password how to get back in', () => {
  render(<LoginPage />)
  expect(screen.getByRole('link', { name: 'support@ashbi.ca' })).toHaveAttribute('href', 'mailto:support@ashbi.ca')
})
