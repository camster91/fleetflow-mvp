import { useEffect, useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import FormModal from './FormModal'
import AutocompleteInput from './AutocompleteInput'
import { Button } from './ui/Button'
import { errorClass, fieldClass, hintClass, labelClass } from './ui/fields'
import * as dataService from '../services/dataServiceWithSync'
import * as recentItems from '../services/recentItems'
import { fromDateAndTime, toDateAndTime } from '../lib/localDateTime'
import { localDateOnly } from '../lib/dateOnly'

interface DeliveryFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (delivery: dataService.Delivery) => void | Promise<void>
  delivery?: dataService.Delivery | null
  /** Changes an edit link suggests; they show in the form and are saved like typed ones. */
  prefill?: Partial<Pick<dataService.Delivery, 'status' | 'notes'>>
}

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Planned' },
  { value: 'picked-up', label: 'Picked up' },
  { value: 'in-transit', label: 'On the way' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'delayed', label: 'Late' },
  { value: 'failed', label: 'Problem' },
  { value: 'cancelled', label: 'Cancelled' },
]
/** How far along each status is; a problem or a late stop keeps the progress it had. */
const STATUS_PROGRESS: Record<string, number> = { pending: 0, 'picked-up': 25, 'in-transit': 50, delivered: 100 }

/** More drivers than this and the buttons become a list. */
const MAX_DRIVER_BUTTONS = 8

const emptyForm = () => ({
  customer: '',
  address: '',
  date: localDateOnly(),
  time: '',
  assignedDriverId: '',
  status: 'pending',
  items: '1',
  arrivalDate: '',
  arrivalTime: '',
  dropoffInstructions: '',
  parkingInstructions: '',
  accessCodes: '',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  businessHours: '',
  securityNotes: '',
  notes: '',
})
type FormState = ReturnType<typeof emptyForm>

/** What a saved client already knows about a stop, so nobody types it twice. */
const placeDetails = (from: dataService.Client | dataService.Delivery) => ({
  contactName: from.contactPerson?.name || '',
  parkingInstructions: from.parkingInstructions || '',
  dropoffInstructions: from.dropoffInstructions || '',
  accessCodes: from.accessCodes?.join(', ') || '',
  securityNotes: from.securityNotes || '',
  businessHours: from.businessHours || '',
})

function formFor(delivery: dataService.Delivery): FormState {
  const due = toDateAndTime(delivery.scheduledTime)
  const arrival = toDateAndTime(delivery.estimatedArrival)
  return {
    ...emptyForm(),
    ...placeDetails(delivery),
    customer: delivery.customer || '',
    address: delivery.address || '',
    date: due.date || localDateOnly(),
    time: due.time,
    arrivalDate: arrival.date,
    arrivalTime: arrival.time,
    assignedDriverId: delivery.assignedDriverId || '',
    status: delivery.status || 'pending',
    items: String(delivery.items || 1),
    contactPhone: delivery.contactPerson?.phone || '',
    contactEmail: delivery.contactPerson?.email || '',
    notes: delivery.notes || '',
  }
}

const clientLabel = (client: dataService.Client) => client.businessName || client.name

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children(id)}
      {error ? <p className={errorClass}>{error}</p> : hint ? <p className={hintClass}>{hint}</p> : null}
    </div>
  )
}

/** Plan a stop: who it is for, where, when and who takes it. Everything else waits behind "Add more details". */
export default function DeliveryFormModal({ isOpen, onClose, onSubmit, delivery, prefill }: DeliveryFormModalProps) {
  const isEditing = !!delivery
  const [form, setForm] = useState<FormState>(emptyForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [savedClient, setSavedClient] = useState(false)
  const [picked, setPicked] = useState<Partial<FormState> | null>(null)
  const [clients, setClients] = useState<dataService.Client[]>([])
  const [drivers, setDrivers] = useState<dataService.DriverOption[]>([])
  const [driversUnavailable, setDriversUnavailable] = useState(false)
  const [recents, setRecents] = useState<recentItems.RecentItems>(recentItems.getRecentItems())

  useEffect(() => {
    if (!isOpen) return
    setForm(delivery ? { ...formFor(delivery), ...prefill } : emptyForm())
    setErrors({})
    setSaving(false)
    setShowMore(!!delivery)
    setSavedClient(false)
    setPicked(null)
    setRecents(recentItems.getRecentItems())
  }, [isOpen, delivery, prefill])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    setDriversUnavailable(false)
    dataService
      .getDrivers()
      .then((list) => active && setDrivers(list))
      .catch(() => {
        if (!active) return
        setDrivers([])
        setDriversUnavailable(true)
      })
    // Saved clients only speed up typing, so the form works without them.
    dataService
      .getClients()
      .then((list) => active && setClients(list))
      .catch(() => active && setClients([]))
    return () => {
      active = false
    }
  }, [isOpen])

  const set = (field: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => (current[field] || current.submit ? { ...current, [field]: '', submit: '' } : current))
  }

  const changeCustomer = (value: string) => {
    set('customer', value)
    setSavedClient(false)
    if (!picked || value === picked.customer) return
    // Another customer: what the saved client filled in, like door codes, must not follow along.
    const blank = emptyForm()
    setForm((current) => {
      const next = { ...current }
      for (const key of Object.keys(picked) as (keyof FormState)[])
        if (key !== 'customer' && current[key] === picked[key]) next[key] = blank[key]
      return next
    })
    setPicked(null)
  }

  const pickClient = (choice: string) => {
    const client = clients[clientChoices.indexOf(choice)]
    if (!client) return
    const filled = {
      ...placeDetails(client),
      customer: clientLabel(client),
      address: client.address,
      contactPhone: client.phone || '',
      contactEmail: client.email || '',
    }
    setForm((current) => ({ ...current, ...filled }))
    setPicked(filled)
    setErrors({})
    setSavedClient(!!client.address)
  }

  const validate = () => {
    const found: Record<string, string> = {}
    if (!form.customer.trim()) found.customer = 'Type the name of the place or person.'
    if (!form.address.trim()) found.address = 'Type the street address, so the driver can find it.'
    if (!form.time && form.date && form.date !== localDateOnly())
      found.time = 'Add a time, so we know it is for that day.'
    if (form.arrivalDate && !form.arrivalTime) found.arrivalTime = 'Add a time too, or clear the day.'
    if (!(Number(form.items) >= 1)) found.items = 'Type 1 or more.'
    if (form.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail))
      found.contactEmail = 'That email is missing something. It should look like name@place.com.'
    setErrors(found)
    return Object.keys(found).length === 0
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      const codes = form.accessCodes
        .split(',')
        .map((code) => code.trim())
        .filter(Boolean)
      const body = {
        customer: form.customer.trim(),
        address: form.address.trim(),
        driver: '',
        assignedDriverId: form.assignedDriverId || null,
        items: Math.floor(Number(form.items)),
        scheduledTime: fromDateAndTime(form.date || localDateOnly(), form.time),
        estimatedArrival: fromDateAndTime(form.arrivalDate || form.date || localDateOnly(), form.arrivalTime),
        contactPerson:
          form.contactName || form.contactPhone || form.contactEmail
            ? {
                ...delivery?.contactPerson,
                name: form.contactName,
                phone: form.contactPhone,
                email: form.contactEmail,
              }
            : isEditing
              ? null
              : undefined,
        parkingInstructions: form.parkingInstructions,
        dropoffInstructions: form.dropoffInstructions,
        accessCodes: codes.length || isEditing ? codes : undefined,
        securityNotes: form.securityNotes,
        businessHours: form.businessHours,
        notes: form.notes,
      }
      const state = {
        status: form.status as dataService.Delivery['status'],
        progress: STATUS_PROGRESS[form.status] ?? delivery?.progress ?? 0,
      }
      const saved = !delivery
        ? await dataService.addDelivery({ ...body, ...state })
        : await dataService.updateDelivery(delivery.id, {
            ...body,
            // Only when it was changed here, so what a driver did in the meantime is kept.
            ...(form.status !== delivery.status && {
              ...state,
              completedTime: form.status === 'delivered' ? new Date().toISOString() : '',
            }),
          })
      if (!saved) throw new Error('That could not be saved. Try again.')
      recentItems.addRecentDelivery({
        customer: body.customer,
        address: body.address,
        contactName: form.contactName,
        contactPhone: form.contactPhone,
        contactEmail: form.contactEmail,
      })
      await onSubmit(saved)
      onClose()
    } catch (error) {
      setErrors({ submit: error instanceof Error ? error.message : 'That could not be saved. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  // Two places can share a name; the street tells them apart.
  const clientChoices = clients.map((client) =>
    clients.filter((other) => clientLabel(other) === clientLabel(client)).length > 1
      ? `${clientLabel(client)}, ${client.address || client.name}`
      : clientLabel(client)
  )
  // A hidden box with a mistake in it opens, so the message can be seen.
  const showAll = showMore || !!errors.contactEmail || !!errors.items || !!errors.arrivalTime
  const statuses = STATUS_OPTIONS.filter(
    ({ value }) => ['pending', 'in-transit', 'delivered', 'cancelled'].includes(value) || value === delivery?.status
  )
  const text = (field: keyof FormState, label: string, hint?: string, props: Record<string, string> = {}) => (
    <Field label={label} hint={hint} error={errors[field]}>
      {(id) => (
        <input
          id={id}
          type="text"
          value={form[field]}
          onChange={(event) => set(field, event.target.value)}
          className={fieldClass}
          {...props}
        />
      )}
    </Field>
  )
  const area = (field: keyof FormState, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => (
        <textarea
          id={id}
          rows={2}
          value={form[field]}
          onChange={(event) => set(field, event.target.value)}
          className={`${fieldClass} py-3`}
        />
      )}
    </Field>
  )

  return (
    <FormModal isOpen={isOpen} onClose={onClose} title={isEditing ? 'Edit delivery' : 'New delivery'} size="md">
      <form onSubmit={handleSubmit} noValidate className="grid gap-5">
        <div>
          <AutocompleteInput
            label="Who is it for?"
            value={form.customer}
            onChange={changeCustomer}
            onSelect={pickClient}
            recentItems={clients.length ? [] : recents.customerNames}
            suggestions={clientChoices}
          />
          {errors.customer ? (
            <p className={errorClass}>{errors.customer}</p>
          ) : (
            <p className={hintClass}>
              {clients.length ? 'A client you saved, or a new name.' : 'A business or a person.'}
            </p>
          )}
        </div>

        {savedClient ? (
          <p className="-mt-2 flex items-center justify-between gap-3 rounded-[14px] bg-tint px-4 py-1.5 text-lg">
            {form.address}
            <button
              type="button"
              onClick={() => setSavedClient(false)}
              className="min-h-11 shrink-0 font-semibold underline underline-offset-4"
            >
              Change
            </button>
          </p>
        ) : (
          <div>
            <AutocompleteInput
              label="Street address"
              value={form.address}
              onChange={(value) => set('address', value)}
              recentItems={recents.addresses}
            />
            {errors.address && <p className={errorClass}>{errors.address}</p>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="What time?" hint={form.time ? undefined : 'Leave empty for any time.'} error={errors.time}>
            {(id) => (
              <input
                id={id}
                type="time"
                value={form.time}
                onChange={(event) => set('time', event.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <Field label="Which day?">
            {(id) => (
              <input
                id={id}
                type="date"
                value={form.date}
                onChange={(event) => set('date', event.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
        </div>

        {driversUnavailable ? (
          <p role="alert" className={errorClass}>
            The driver list didn&apos;t load. You can save this now and pick a driver later.
          </p>
        ) : drivers.length > MAX_DRIVER_BUTTONS ? (
          <Field label="Who is taking it?">
            {(id) => (
              <select
                id={id}
                value={form.assignedDriverId}
                onChange={(event) => set('assignedDriverId', event.target.value)}
                className={fieldClass}
              >
                <option value="">Decide later</option>
                {drivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <fieldset>
            <legend className={labelClass}>Who is taking it?</legend>
            <div className="flex flex-wrap gap-2">
              {[...drivers, { id: '', label: 'Decide later' }].map((driver) => (
                <label
                  key={driver.id}
                  className="inline-flex min-h-[46px] cursor-pointer items-center rounded-full bg-tint px-[18px] font-semibold hover:bg-blue-100 has-checked:bg-deep has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#4d8f2a]"
                >
                  <input
                    type="radio"
                    name="driver"
                    value={driver.id}
                    checked={form.assignedDriverId === driver.id}
                    onChange={() => set('assignedDriverId', driver.id)}
                    className="sr-only"
                  />
                  {driver.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {isEditing && (
          <Field label="Status">
            {(id) => (
              <select
                id={id}
                value={form.status}
                onChange={(event) => set('status', event.target.value)}
                className={fieldClass}
              >
                {statuses.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}

        {!showAll && (
          <button
            type="button"
            onClick={() => setShowMore(true)}
            className="flex min-h-11 items-center gap-1.5 text-left font-semibold"
          >
            <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
            Add parking, door notes or a phone number
          </button>
        )}

        <div hidden={!showAll} className="grid gap-5 [&[hidden]]:hidden">
          {text('items', 'How many items?', undefined, { type: 'number', min: '1', inputMode: 'numeric' })}
          {area('dropoffInstructions', 'At the door', 'Like which door to use, or who to ask for.')}
          {area('parkingInstructions', 'Parking')}
          {text('accessCodes', 'Access codes', 'If there are a few, put a comma between them.')}
          {text('contactName', 'Contact name')}
          {text('contactPhone', 'Phone number', undefined, { type: 'tel', autoComplete: 'off' })}
          {text('contactEmail', 'Email', undefined, { type: 'email', autoComplete: 'off' })}
          {text('businessHours', 'When are they open?')}
          {area('securityNotes', 'Security notes')}
          {area('notes', 'Anything else?')}
          {isEditing && (
            <div className="grid grid-cols-2 gap-3">
              {text('arrivalTime', 'Expected at', undefined, { type: 'time' })}
              {text('arrivalDate', 'Expected on', undefined, { type: 'date' })}
            </div>
          )}
        </div>

        {errors.submit && (
          <p role="alert" className="rounded-[14px] bg-red-50 px-4 py-3 font-medium text-late">
            {errors.submit}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={saving}>
          {isEditing ? 'Save changes' : 'Add delivery'}
        </Button>
      </form>
    </FormModal>
  )
}
