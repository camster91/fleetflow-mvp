import { navItemsFor } from '../../components/layouts/DashboardLayout'
import type { TeamRole } from '../../types'

jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/' }) }))

const labels = (role: TeamRole | null) => navItemsFor(role).map(({ label }) => label)

test('the menu shows each role only the pages it can open', () => {
  expect(labels('OWNER')).toEqual(['Today', 'Deliveries', 'Clients', 'Vehicles', 'Team'])
  expect(labels('DISPATCHER')).toEqual(['Today', 'Deliveries', 'Clients', 'Vehicles', 'Team'])
  expect(labels('DRIVER')).toEqual(['Today', 'Deliveries', 'Vehicles'])
  expect(labels(null)).toEqual(['Today'])
})

test('a role that cannot open vehicles still gets to maintenance', () => {
  expect(labels('TECHNICIAN')).toContain('Maintenance')
})
