import React from 'react'
import { render as renderBare, screen, waitFor, fireEvent } from '@testing-library/react'
import Dashboard from '../../pages/dashboard'
import { ConfirmDialogProvider } from '../../components/ui/ConfirmDialog'

const render = (page: React.ReactElement) => renderBare(page, { wrapper: ConfirmDialogProvider })

let mockRole = 'OWNER'
jest.mock('../../lib/session', () => ({
  useSession: () => ({
    data: { user: { name: 'Casey', email: 'c@example.test', role: mockRole } },
    status: 'authenticated',
  }),
}))
jest.mock('next/router', () => ({ useRouter: () => ({ replace: jest.fn() }) }))
jest.mock('../../components/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: any) => <main>{children}</main>,
}))
jest.mock('../../services/apiService', () => ({
  getVehicles: jest.fn().mockResolvedValue([
    {
      id: 'v1',
      name: 'Unit 7',
      status: 'active',
      driver: 'Pat',
      location: 'Depot',
      mileage: 20,
      maintenanceDue: true,
    },
  ]),
  getDeliveries: jest
    .fn()
    .mockResolvedValue([
      { id: 'd1', customer: 'North Shop', address: '1 Road', status: 'pending', driver: 'Pat', items: 2, progress: 0 },
    ]),
  getMaintenanceTasks: jest
    .fn()
    .mockResolvedValue([
      { id: 'm1', vehicle: 'Unit 7', type: 'Brakes', dueDate: '2026-08-01', priority: 'high', completed: false },
    ]),
}))

describe('role dashboards', () => {
  const dto = (returnedRole: string, deliveryAvailable = true) => ({
    role: returnedRole,
    dashboardRole: ['OWNER', 'ADMIN', 'MANAGER'].includes(returnedRole)
      ? 'admin'
      : returnedRole === 'DISPATCHER'
        ? 'dispatcher'
        : returnedRole === 'TECHNICIAN'
          ? 'maintenance'
          : returnedRole === 'DRIVER'
            ? 'driver'
            : 'viewer',
    onboardingCompleted: true,
    decisions: ['One', 'Two', 'Three'],
    actions:
      returnedRole === 'VIEWER'
        ? []
        : returnedRole === 'DRIVER'
          ? [
              { label: 'Open my deliveries', href: '/deliveries' },
              { label: 'View my assigned vehicle', href: '/vehicles' },
            ]
          : [
              { label: 'Act one', href: '/one' },
              { label: 'Act two', href: '/two' },
              { label: 'Act three', href: '/three' },
            ],
    sources: {
      vehicles: {
        available: true,
        items: [
          {
            id: 'v1',
            name: 'Unit 7',
            status: 'active',
            driver: 'Pat',
            location: 'Depot',
            mileage: 20,
            maintenanceDue: true,
          },
        ],
        total: 1,
      },
      deliveries: {
        available: deliveryAvailable,
        items: deliveryAvailable
          ? [
              {
                id: 'd1',
                customer: 'North Shop',
                address: '1 Road',
                status: 'pending',
                driver: 'Pat',
                items: 2,
                progress: 0,
              },
            ]
          : [],
        total: deliveryAvailable ? 1 : null,
      },
      maintenance: {
        available: true,
        items: [
          { id: 'm1', vehicle: 'Unit 7', type: 'Brakes', dueDate: '2026-08-01', priority: 'high', completed: false },
        ],
        total: 1,
      },
    },
  })
  beforeEach(() => {
    global.fetch = jest.fn().mockImplementation(() => {
      const returnedRole = mockRole
      return Promise.resolve({ ok: true, json: async () => dto(returnedRole) })
    }) as jest.Mock
  })

  test.each([
    ['OWNER', 'All good. One stop to go.'],
    ['DISPATCHER', 'All good. One stop to go.'],
    ['TECHNICIAN', 'Maintenance today'],
    ['DRIVER', 'North Shop'],
    ['VIEWER', 'All good. One stop to go.'],
  ])('routes %s to the day they may see', async (nextRole, heading) => {
    mockRole = nextRole
    render(<Dashboard />)
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
  })

  test('does not prefetch broad collection APIs before canonical context succeeds', async () => {
    const api = require('../../services/apiService')
    ;(global.fetch as jest.Mock).mockImplementation(() => new Promise(() => {}))
    render(<Dashboard />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading your day')
    expect(api.getVehicles).not.toHaveBeenCalled()
    expect(api.getDeliveries).not.toHaveBeenCalled()
    expect(api.getMaintenanceTasks).not.toHaveBeenCalled()
  })

  test.each([
    { ok: false, status: 403 },
    { ok: true, json: async () => ({ role: 'ROOT' }) },
  ])('fails closed for denied or malformed canonical context', async (response) => {
    ;(global.fetch as jest.Mock).mockResolvedValue(response)
    render(<Dashboard />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/your day can’t be opened/i)
    expect(screen.queryByText('Add vehicle')).not.toBeInTheDocument()
  })

  test('puts late maintenance and stops without a driver ahead of the rest of the day', async () => {
    mockRole = 'OWNER'
    const body = dto('OWNER')
    const [stop] = body.sources.deliveries.items
    body.sources.deliveries.items = [
      { ...stop, id: 'd2', customer: 'Going Fine', status: 'in-transit' },
      { ...stop, id: 'd3', customer: 'No Driver Yet', driver: '' },
    ]
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => body })
    render(<Dashboard />)
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('One stop needs a driver.')
    const needsYou = screen.getByRole('region', { name: 'Needs you' })
    expect(needsYou).toHaveTextContent('No Driver Yet')
    expect(needsYou).toHaveTextContent('Brakes')
    expect(needsYou).not.toHaveTextContent('Going Fine')
    const text = document.body.textContent || ''
    expect(text.indexOf('Needs you')).toBeLessThan(text.indexOf('On the way'))
  })

  test('a viewer can read the day but is offered nothing to change', async () => {
    mockRole = 'VIEWER'
    render(<Dashboard />)
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('button', { name: 'New delivery' })).not.toBeInTheDocument()
  })

  test('driver exposes no fleet-management actions, only the next stop', async () => {
    mockRole = 'DRIVER'
    render(<Dashboard />)
    await screen.findByRole('heading', { name: 'North Shop' })
    expect(screen.queryByText('New delivery')).not.toBeInTheDocument()
    expect(screen.queryByText('Pick a driver')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open this stop' })).toHaveAttribute('href', '/driver/delivery/d1')
  })

  test('shows partial failure with retry without discarding successful data', async () => {
    mockRole = 'DISPATCHER'
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => dto('DISPATCHER', false) })
    render(<Dashboard />)
    expect(await screen.findByText(/Some of this page could not be loaded/)).toBeInTheDocument()
    expect(document.body).toHaveTextContent('Unit 7')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  test('a source the role may not view is not reported as a partial outage', async () => {
    mockRole = 'DISPATCHER'
    const body = dto('DISPATCHER')
    body.sources.maintenance = {
      available: false,
      error: 'FORBIDDEN',
      items: [],
      total: null,
      truncated: false,
    } as never
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => body })
    render(<Dashboard />)
    expect(await screen.findByRole('heading', { name: 'All good. One stop to go.' })).toBeInTheDocument()
    expect(screen.queryByText(/Some of this page could not be loaded/)).not.toBeInTheDocument()
    expect(screen.queryByText('Brakes')).not.toBeInTheDocument()
  })

  test('recovers after retrying a partial response', async () => {
    const partial = dto('DISPATCHER', false)
    const healthy = dto('DISPATCHER', true)
    ;(global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, json: async () => partial })
      .mockResolvedValueOnce({ ok: true, json: async () => healthy })
    render(<Dashboard />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument())
  })

  test('ignores an older dashboard request that completes after a newer retry', async () => {
    let resolveOld: any, resolveNew: any
    const old = new Promise((resolve) => {
        resolveOld = resolve
      }),
      newer = new Promise((resolve) => {
        resolveNew = resolve
      })
    ;(global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, json: async () => dto('DISPATCHER', false) })
      .mockReturnValueOnce(old)
      .mockReturnValueOnce(newer)
    render(<Dashboard />)
    const retry = await screen.findByRole('button', { name: 'Try again' })
    fireEvent.click(retry)
    fireEvent.click(retry)
    const withTask = (type: string) => {
      const body = dto('DISPATCHER')
      body.sources.maintenance.items = [
        { id: 'm1', vehicle: 'Unit 7', type, dueDate: '2026-08-01', priority: 'high', completed: false },
      ]
      return body
    }
    resolveNew({ ok: true, json: async () => withTask('Newest') })
    await screen.findByText('Newest')
    resolveOld({ ok: true, json: async () => withTask('Stale') })
    await Promise.resolve()
    expect(screen.queryByText('Stale')).not.toBeInTheDocument()
  })

  test.each(['OWNER', 'DISPATCHER', 'TECHNICIAN', 'DRIVER', 'VIEWER'])(
    'renders a truthful empty state for %s',
    async (nextRole) => {
      const empty = dto(nextRole)
      for (const source of Object.values(empty.sources)) {
        source.items = []
        source.total = 0
      }
      ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => empty })
      render(<Dashboard />)
      expect(
        await screen.findByText(nextRole === 'DRIVER' ? 'No stops yet' : 'Nothing needs you right now.')
      ).toBeInTheDocument()
    }
  )

  test('shows how far along each driver is, and links to what was delivered today', async () => {
    mockRole = 'DISPATCHER'
    const body = {
      ...dto('DISPATCHER'),
      today: {
        unassigned: 0,
        onTheRoad: 0,
        problems: 0,
        deliveredToday: 9,
        openStops: 1,
        maintenanceOverdue: null,
        drivers: [{ name: 'Pat', done: 9, total: 10 }],
      },
    }
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => body })
    render(<Dashboard />)
    expect(await screen.findByText('9 of 10')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '9 delivered today' })).toHaveAttribute(
      'href',
      '/deliveries?status=delivered'
    )
  })

  test('a driver with no stops left is told they are done', async () => {
    mockRole = 'DRIVER'
    const body = dto('DRIVER')
    body.sources.deliveries.items = []
    body.sources.deliveries.total = 0
    const today = { unassigned: 0, onTheRoad: 0, problems: 0, deliveredToday: 4, openStops: 0, maintenanceOverdue: 0 }
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ ...body, today }) })
    render(<Dashboard />)
    expect(await screen.findByText('All done. Nice work.')).toBeInTheDocument()
    expect(screen.getByText('4 delivered today')).toBeInTheDocument()
  })

  test('never renders legacy demo identities or metrics', async () => {
    mockRole = 'ADMIN'
    render(<Dashboard />)
    await waitFor(() => expect(document.body).toHaveTextContent('Unit 7'))
    expect(document.body).not.toHaveTextContent('John Smith')
    expect(document.body).not.toHaveTextContent('99.9%')
    expect(document.body).not.toHaveTextContent('$24,580')
  })
})
