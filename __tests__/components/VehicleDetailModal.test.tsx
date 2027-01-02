import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import VehicleDetailModal from '../../components/VehicleDetailModal'

const vehicle = {
  id: 'v1',
  name: 'Ford Transit Van',
  status: 'active' as const,
  driver: 'Maria Rodriguez',
  location: 'Downtown Depot',
  eta: 'N/A',
  mileage: 45230,
  maintenanceDue: false,
  vehicleType: 'van',
  licensePlate: 'ABC 123',
  year: 2023,
  lastService: '2026-11-03',
}
const task = { id: 'm1', title: 'Oil change', dueDate: '2027-01-05', completed: false, completedDate: null }

const details = (body: object, ok = true) =>
  (global.fetch as jest.Mock).mockResolvedValue({ ok, json: () => Promise.resolve(body) })

describe('VehicleDetailModal', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    details({ maintenanceTasks: [], driverUser: null })
  })

  test('renders nothing when closed or without a vehicle', () => {
    const { rerender } = render(<VehicleDetailModal isOpen={false} onClose={jest.fn()} vehicle={vehicle} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    rerender(<VehicleDetailModal isOpen onClose={jest.fn()} vehicle={null} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('shows what is known on one page, and leaves out what is not', async () => {
    details({ maintenanceTasks: [task], driverUser: { name: 'Maria', email: 'maria@example.test', image: null } })
    render(<VehicleDetailModal isOpen onClose={jest.fn()} vehicle={vehicle} />)
    expect(screen.getByRole('dialog', { name: 'Ford Transit Van' })).toBeInTheDocument()
    expect(screen.getByText('In use')).toBeInTheDocument()
    expect(screen.getByText('2023 Van, ABC 123')).toBeInTheDocument()
    expect(screen.getByText('45,230')).toBeInTheDocument()
    // A service date is a calendar day, so it reads the same in every time zone.
    expect(screen.getByText(/Nov.* 3/)).toBeInTheDocument()
    expect(screen.queryByText('Arriving')).not.toBeInTheDocument()
    expect(screen.queryByText('Next service')).not.toBeInTheDocument()
    expect(await screen.findByText('Oil change')).toBeInTheDocument()
    expect(screen.getByText(/Due Jan 5/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'maria@example.test' })).toHaveAttribute(
      'href',
      'mailto:maria@example.test'
    )
    expect(screen.getByRole('link', { name: 'Downtown Depot' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=Downtown%20Depot'
    )
  })

  test('says when the vehicle needs a service', async () => {
    render(<VehicleDetailModal isOpen onClose={jest.fn()} vehicle={{ ...vehicle, maintenanceDue: true }} />)
    expect(await screen.findByText('This vehicle needs a service.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Loading…')).not.toBeInTheDocument())
    expect(screen.queryByText('Nothing planned.')).not.toBeInTheDocument()
  })

  test('says so when the maintenance list cannot be loaded, instead of showing none', async () => {
    details({}, false)
    render(<VehicleDetailModal isOpen onClose={jest.fn()} vehicle={vehicle} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('The maintenance list didn’t load')
    expect(screen.queryByText('Nothing planned.')).not.toBeInTheDocument()
  })

  test('offers Edit and Delete only when they are allowed', async () => {
    const onEdit = jest.fn()
    const onClose = jest.fn()
    const { rerender } = render(<VehicleDetailModal isOpen onClose={onClose} vehicle={vehicle} />)
    await screen.findByText('Nothing planned.')
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    rerender(<VehicleDetailModal isOpen onClose={onClose} vehicle={vehicle} onEdit={onEdit} onDelete={jest.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(onClose).toHaveBeenCalled()
  })
})
