import { fireEvent, render, screen, within } from '@testing-library/react'
import HomePage from '../../pages/index'

test('says what Stopline does and points new businesses to sign up', () => {
  render(<HomePage />)

  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/deliveries/i)

  // Navbar, hero and closing section all lead to sign-up, not only to sign in.
  const signUpLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/auth/signup')
  expect(signUpLinks.length).toBeGreaterThanOrEqual(3)

  // How it works, in order. Without 3D (as here) each step has a still picture of the real screen.
  const tour = screen.getByRole('region', { name: 'How it works' })
  expect(
    within(tour)
      .getAllByRole('heading')
      .map((heading) => heading.textContent)
  ).toEqual(['Type where it is going', 'Pick who is taking it', 'They tap Delivered'])
  expect(within(tour).getAllByRole('img')).toHaveLength(3)
})

test('shows the free trial, and the monthly price once one is set', () => {
  const { unmount } = render(<HomePage />)
  expect(screen.getAllByText(/Free 14-day trial\./).length).toBeGreaterThan(0)
  unmount()

  render(<HomePage price="$29 USD/month" />)
  expect(screen.getAllByText(/Free for 14 days, then \$29 USD\/month\./).length).toBeGreaterThan(0)
})

test('adds up the price for the number of drivers, and shows no price until one is saved', () => {
  const { unmount } = render(<HomePage />)
  expect(screen.queryByText('How many drivers?')).not.toBeInTheDocument()
  unmount()

  render(<HomePage plan={{ monthly: 29, includedDrivers: 3, extraDriver: 9, currency: 'usd' }} />)
  expect(screen.getByText('$29')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'One driver more' }))
  fireEvent.click(screen.getByRole('button', { name: 'One driver more' }))
  expect(screen.getByText('$47')).toBeInTheDocument()
  // Fewer drivers than the plan includes still costs the monthly price.
  for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'One driver less' }))
  expect(screen.getByText('$29')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'One driver less' })).toBeDisabled()
})
