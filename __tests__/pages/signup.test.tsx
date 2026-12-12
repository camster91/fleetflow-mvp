import { fireEvent, render, screen } from '@testing-library/react'
import SignUpPage from '../../pages/auth/signup'

const mockFetch = jest.fn()
beforeEach(() => {
  mockFetch.mockReset()
  global.fetch = mockFetch as unknown as typeof fetch
})

test('asks for only name, business, email and password, and shows why sign-up failed', async () => {
  mockFetch.mockResolvedValue({ ok: false, json: async () => ({ error: 'This email already has an account.' }) })
  render(<SignUpPage />)
  expect(screen.getAllByRole('textbox')).toHaveLength(3)
  fireEvent.change(screen.getByLabelText(/Your name/), { target: { value: 'Pat Lee' } })
  fireEvent.change(screen.getByLabelText(/Business name/), { target: { value: 'Northside' } })
  fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: ' pat@example.test ' } })
  fireEvent.change(screen.getByLabelText(/Password/), { target: { value: 'a good long password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('This email already has an account.')
  const [url, init] = mockFetch.mock.calls[0]
  expect(url).toBe('/api/auth/signup')
  expect(JSON.parse(init.body)).toEqual({
    name: 'Pat Lee',
    company: 'Northside',
    email: 'pat@example.test',
    password: 'a good long password',
  })
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth/login')
})
