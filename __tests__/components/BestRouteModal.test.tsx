import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BestRouteButton from '@/components/BestRouteButton'
import BestRouteModal, { drivingTime } from '@/components/BestRouteModal'

const stops = [
  { id: 'a', customer: 'North Shop', address: '1 Main St', stopOrder: null },
  { id: 'b', customer: 'South Cafe', address: '2 Main St', stopOrder: null },
]
const driver = { id: 'd1', name: 'Sam', label: 'Sam' }

function answers(routes: Record<string, { ok?: boolean; body: object }>) {
  const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
    const { ok = true, body } = url === '/api/drivers' ? { body: { drivers: [driver] } } : routes[init?.method ?? 'GET']
    return { ok, status: ok ? 200 : 400, json: async () => body }
  })
  global.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}
const names = () => screen.getAllByRole('listitem').map((item) => item.textContent)

describe('BestRouteButton', () => {
  it('stays hidden until a Google Maps key is saved', async () => {
    const fetchMock = answers({ GET: { body: { ready: false, startAddress: '', stops: [] } } })
    const { container } = render(<BestRouteButton />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('opens the planner once it is ready', async () => {
    answers({ GET: { body: { ready: true, startAddress: '', stops: [] } } })
    render(<BestRouteButton />)
    await userEvent.click(await screen.findByRole('button', { name: 'Best route' }))
    expect(await screen.findByRole('dialog', { name: 'Best route' })).toBeInTheDocument()
  })
})

describe('BestRouteModal', () => {
  it('sorts the only driver’s stops in one press', async () => {
    const planned = [
      { ...stops[1], stopOrder: 1 },
      { ...stops[0], stopOrder: 2 },
    ]
    answers({
      GET: { body: { ready: true, startAddress: 'Depot', stops } },
      POST: { body: { startAddress: 'Depot', stops: planned, drivingMinutes: 70, checkAddresses: ['North Shop'] } },
    })
    render(<BestRouteModal onClose={jest.fn()} />)
    await screen.findByText('North Shop')
    expect(names()[0]).toContain('North Shop')
    expect(screen.getByLabelText(/leaves from/i)).toHaveValue('Depot')
    await userEvent.click(screen.getByRole('button', { name: 'Plan best route' }))
    expect(await screen.findByText(/About 1 h 10 min of driving/)).toBeInTheDocument()
    expect(names()[0]).toContain('South Cafe')
    expect(screen.getByText(/Google wasn’t sure about the address for North Shop/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('shows what went wrong and keeps the list', async () => {
    answers({
      GET: { body: { ready: true, startAddress: 'Depot', stops } },
      POST: { ok: false, body: { error: 'Google Maps can’t find the address for South Cafe. Fix it and try again.' } },
    })
    render(<BestRouteModal onClose={jest.fn()} />)
    await screen.findByText('North Shop')
    await userEvent.click(screen.getByRole('button', { name: 'Plan best route' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('South Cafe')
    expect(names()).toHaveLength(2)
  })

  it('writes driving time in plain words', () => {
    expect([drivingTime(45), drivingTime(60), drivingTime(130)]).toEqual(['45 min', '1 h', '2 h 10 min'])
  })
})
