import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import VehicleFormModal from '../../components/VehicleFormModal'
import DeliveryFormModal from '../../components/DeliveryFormModal'
import ClientFormModal from '../../components/ClientFormModal'

const mockAddVehicle = jest.fn(),
  mockUpdateVehicle = jest.fn(),
  mockAddDelivery = jest.fn(),
  mockUpdateDelivery = jest.fn(),
  mockGetDrivers = jest.fn(),
  mockGetClients = jest.fn(),
  mockUpdateClient = jest.fn()
jest.mock('../../services/dataServiceWithSync', () => ({
  addVehicle: (v: unknown) => mockAddVehicle(v),
  updateVehicle: (id: string, v: unknown) => mockUpdateVehicle(id, v),
  addDelivery: (v: unknown) => mockAddDelivery(v),
  updateDelivery: (id: string, v: unknown) => mockUpdateDelivery(id, v),
  getDrivers: () => mockGetDrivers(),
  getClients: () => mockGetClients(),
  updateClient: (id: string, v: unknown) => mockUpdateClient(id, v),
}))
jest.mock('../../components/FormModal', () => ({
  __esModule: true,
  default: ({ children, isOpen }: { children: React.ReactNode; isOpen: boolean }) =>
    isOpen ? <div>{children}</div> : null,
}))

const change = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const delivery = {
  id: 'd1',
  customer: 'Customer',
  address: '1 Road',
  status: 'pending' as const,
  driver: 'Alex',
  assignedDriverId: 'driver-b',
  items: 1,
  progress: 0,
}
const vehicle = {
  id: 'v1',
  name: 'Van',
  status: 'active' as const,
  driver: 'Alex',
  assignedDriverId: 'driver-a',
  location: '',
  eta: '',
  mileage: 0,
  maintenanceDue: false,
  fuelLevel: 40,
}

beforeEach(() => {
  jest.clearAllMocks()
  localStorage.clear()
  mockGetDrivers.mockResolvedValue([
    { id: 'driver-a', name: 'Alex', label: 'Alex · iver-a' },
    { id: 'driver-b', name: 'Alex', label: 'Alex · iver-b' },
  ])
  mockGetClients.mockResolvedValue([])
  mockAddVehicle.mockResolvedValue({ id: 'v1' })
  mockUpdateVehicle.mockResolvedValue({ id: 'v1' })
  mockAddDelivery.mockResolvedValue({ id: 'd1' })
  mockUpdateDelivery.mockResolvedValue({ id: 'd1' })
  mockUpdateClient.mockResolvedValue({ id: 'c1', name: 'Cafe' })
})

describe('stable driver form assignment', () => {
  it('creates a vehicle using the selected driver id and can clear it on edit', async () => {
    const { rerender } = render(<VehicleFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} />)
    change('Name', 'Van')
    await screen.findByRole('option', { name: 'Alex · iver-a' })
    change('Who drives it?', 'driver-a')
    press('Add vehicle')
    await waitFor(() =>
      expect(mockAddVehicle).toHaveBeenCalledWith(expect.objectContaining({ assignedDriverId: 'driver-a', driver: '' }))
    )
    rerender(<VehicleFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} vehicle={vehicle} />)
    change('Who drives it?', '')
    press('Save changes')
    await waitFor(() =>
      expect(mockUpdateVehicle).toHaveBeenCalledWith(
        'v1',
        // Saved details the form does not show, like the fuel level, are kept.
        expect.objectContaining({ assignedDriverId: null, driver: '', fuelLevel: 40 })
      )
    )
  })

  it('creates and reassigns a delivery by id even when names duplicate', async () => {
    const { rerender } = render(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} />)
    change('Who is it for?', 'Customer')
    change('Street address', '1 Road')
    fireEvent.click(await screen.findByRole('radio', { name: 'Alex · iver-b' }))
    press('Add delivery')
    await waitFor(() =>
      expect(mockAddDelivery).toHaveBeenCalledWith(
        expect.objectContaining({ assignedDriverId: 'driver-b', driver: '' })
      )
    )
    rerender(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} delivery={delivery} />)
    expect(screen.getByRole('radio', { name: 'Alex · iver-b' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Alex · iver-a' }))
    press('Save changes')
    await waitFor(() =>
      expect(mockUpdateDelivery).toHaveBeenCalledWith(
        'd1',
        expect.objectContaining({ assignedDriverId: 'driver-a', driver: '' })
      )
    )
  })
})

describe('delivery form', () => {
  it('opens with only the planning boxes, and none of them looks filled in', async () => {
    const { container } = render(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} />)
    await screen.findByRole('radio', { name: 'Decide later' })
    expect(container.querySelector('[placeholder]')).toBeNull()
    expect(screen.getByLabelText('Phone number')).not.toBeVisible()
    press('Add parking, door notes or a phone number')
    expect(screen.getByLabelText('Phone number')).toBeVisible()
    // Status belongs to a delivery that exists.
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
  })

  it('sends the time as an exact moment and shows the same time again', async () => {
    const { rerender } = render(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} />)
    change('Who is it for?', 'Customer')
    change('Street address', '1 Road')
    change(/What time/, '15:00')
    change('Which day?', '2027-03-02')
    press('Add delivery')
    await waitFor(() => expect(mockAddDelivery).toHaveBeenCalled())
    const sent = mockAddDelivery.mock.calls[0][0].scheduledTime
    expect(sent).toBe(new Date('2027-03-02T15:00').toISOString())

    rerender(
      <DeliveryFormModal
        isOpen
        onClose={jest.fn()}
        onSubmit={jest.fn()}
        delivery={{ ...delivery, scheduledTime: sent }}
      />
    )
    expect(screen.getByLabelText(/What time/)).toHaveValue('15:00')
    expect(screen.getByLabelText('Which day?')).toHaveValue('2027-03-02')
  })

  it('asks for a time instead of quietly dropping the day', async () => {
    render(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} delivery={delivery} />)
    change('Which day?', '2099-03-02')
    press('Save changes')
    expect(await screen.findByText('Add a time, so we know it is for that day.')).toBeInTheDocument()
    expect(mockUpdateDelivery).not.toHaveBeenCalled()
  })

  it('sends the status only when it was changed here, and the delivered time with it', async () => {
    render(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} delivery={delivery} />)
    press('Save changes')
    await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))
    expect(mockUpdateDelivery.mock.calls[0][1]).not.toHaveProperty('status')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled())
    change('Status', 'delivered')
    press('Save changes')
    await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(2))
    expect(mockUpdateDelivery.mock.calls[1][1]).toEqual(
      expect.objectContaining({ status: 'delivered', progress: 100, completedTime: expect.stringMatching(/Z$/) })
    )
  })

  it('can remove the contact, and keeps contact details it does not show', async () => {
    const contactPerson = { name: 'Ana', phone: '555', department: 'Kitchen' }
    render(
      <DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} delivery={{ ...delivery, contactPerson }} />
    )
    change('Contact name', 'Ana B')
    press('Save changes')
    await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))
    expect(mockUpdateDelivery.mock.calls[0][1].contactPerson).toEqual(
      expect.objectContaining({ name: 'Ana B', department: 'Kitchen' })
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled())
    change('Contact name', '')
    change('Phone number', '')
    press('Save changes')
    await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(2))
    expect(mockUpdateDelivery.mock.calls[1][1].contactPerson).toBeNull()
  })

  it('tells two clients with one name apart, and drops door codes when the customer changes', async () => {
    mockGetClients.mockResolvedValue([
      { id: 'c1', name: 'Corner Cup', type: 'cafe', address: '18 Alder St', accessCodes: ['1111'] },
      { id: 'c2', name: 'Corner Cup', type: 'cafe', address: '9 Birch Ave', accessCodes: ['2222'] },
    ])
    render(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} />)
    await screen.findByText('A client you saved, or a new name.')
    change('Who is it for?', 'Corner Cup')
    fireEvent.click(screen.getByRole('button', { name: /9 Birch Ave/ }))
    expect(screen.getByRole('combobox', { name: 'Who is it for?' })).toHaveValue('Corner Cup')
    expect(screen.getByText('9 Birch Ave')).toBeInTheDocument()
    expect(screen.getByLabelText('Access codes')).toHaveValue('2222')
    change('Who is it for?', 'Someone else')
    expect(screen.getByLabelText('Access codes')).toHaveValue('')
    expect(screen.getByLabelText('Street address')).toHaveValue('')
  })

  it('fills in the address and door notes of a saved client', async () => {
    mockGetClients.mockResolvedValue([
      { id: 'c1', name: 'Corner Cafe', type: 'cafe', address: '18 Alder St', dropoffInstructions: 'Side door' },
    ])
    render(<DeliveryFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} />)
    await screen.findByText('A client you saved, or a new name.')
    change('Who is it for?', 'Corner')
    fireEvent.click(screen.getByRole('button', { name: 'Corner Cafe' }))
    press('Add delivery')
    await waitFor(() =>
      expect(mockAddDelivery).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: 'Corner Cafe',
          address: '18 Alder St',
          dropoffInstructions: 'Side door',
        })
      )
    )
  })
})

describe('boxes behind "more details"', () => {
  it('open when one of them needs fixing, and stay open while it is fixed', async () => {
    render(<VehicleFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} vehicle={vehicle} />)
    press('Show more details')
    change('Year', '23')
    press('Show more details')
    expect(screen.queryByLabelText('Year')).not.toBeInTheDocument()
    press('Save changes')
    change('Year', '2023')
    expect(screen.getByLabelText('Year')).toHaveValue('2023')
  })
})

describe('client form', () => {
  it('keeps saved details it does not show, like the rating', async () => {
    const client = {
      id: 'c1',
      name: 'Cafe',
      type: 'cafe' as const,
      address: '1 Road',
      rating: 5 as const,
      lastDeliveryDate: '2026-12-01',
    }
    render(<ClientFormModal isOpen onClose={jest.fn()} onSubmit={jest.fn()} client={client as never} />)
    change('Phone', '555 0100')
    press('Save changes')
    await waitFor(() =>
      expect(mockUpdateClient).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({ phone: '555 0100', rating: 5, lastDeliveryDate: '2026-12-01', type: 'cafe' })
      )
    )
  })
})
