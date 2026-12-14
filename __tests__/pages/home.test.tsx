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
