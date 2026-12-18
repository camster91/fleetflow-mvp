import { render, screen } from '@testing-library/react'
import HomePage from '../../pages/index'

test('says what Stopline does and points new businesses to sign up', () => {
  render(<HomePage />)

  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/deliveries/i)

  // Navbar, hero and closing section all lead to sign-up, not only to sign in.
  const signUpLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/auth/signup')
  expect(signUpLinks.length).toBeGreaterThanOrEqual(3)

  // The three steps to a first delivery, in order.
  const steps = screen.getAllByRole('listitem').map((item) => item.querySelector('h3')?.textContent)
  expect(steps).toEqual(['Create your account', 'Add your drivers', 'Plan a delivery'])
})

test('shows the free trial, and the monthly price once one is set', () => {
  const { unmount } = render(<HomePage />)
  expect(screen.getAllByText(/Free 14-day trial\./).length).toBeGreaterThan(0)
  unmount()

  render(<HomePage price="$29 USD/month" />)
  expect(screen.getAllByText(/Free for 14 days, then \$29 USD\/month\./).length).toBeGreaterThan(0)
})
