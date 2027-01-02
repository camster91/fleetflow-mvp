import { useEffect, useState } from 'react'
import FormModal from './FormModal'
import { Button } from './ui/Button'
import { Input, Select } from './ui/Input'
import { MoreFields } from './ui/MoreFields'
import { errorClass } from './ui/fields'
import * as dataService from '../services/dataServiceWithSync'
import { VEHICLE_STATUS, VEHICLE_TYPES } from '../lib/vehicleWords'

interface VehicleFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (vehicle: dataService.Vehicle) => void
  vehicle?: dataService.Vehicle | null
}

/** Numbers are kept as typed, so a box can be empty. */
const toForm = (vehicle?: dataService.Vehicle | null) => ({
  name: vehicle?.name ?? '',
  assignedDriverId: vehicle?.assignedDriverId ?? '',
  vehicleType: vehicle?.vehicleType || 'van',
  licensePlate: vehicle?.licensePlate ?? '',
  year: vehicle?.year ? String(vehicle.year) : '',
  location: vehicle?.location ?? '',
  mileage: vehicle?.mileage ? String(vehicle.mileage) : '',
  status: vehicle?.status ?? ('active' as dataService.Vehicle['status']),
  maintenanceDue: vehicle?.maintenanceDue ?? false,
  lastService: vehicle?.lastService?.slice(0, 10) ?? '',
  nextService: vehicle?.nextService?.slice(0, 10) ?? '',
})
type Form = ReturnType<typeof toForm>

/** A name and who drives it are enough to start. The rest waits behind "Add more details". */
export default function VehicleFormModal({ isOpen, onClose, onSubmit, vehicle }: VehicleFormModalProps) {
  const [form, setForm] = useState<Form>(() => toForm(vehicle))
  const [errors, setErrors] = useState<Partial<Record<keyof Form | 'submit', string>>>({})
  const [saving, setSaving] = useState(false)
  const [drivers, setDrivers] = useState<dataService.DriverOption[]>([])
  const [driversUnavailable, setDriversUnavailable] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setForm(toForm(vehicle))
    setErrors({})
    setDriversUnavailable(false)
    let active = true
    dataService
      .getDrivers()
      .then((list) => active && setDrivers(list))
      .catch(() => active && setDriversUnavailable(true))
    return () => {
      active = false
    }
  }, [isOpen, vehicle])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }
  const text = (key: 'name' | 'licensePlate' | 'year' | 'location' | 'mileage' | 'lastService' | 'nextService') => ({
    fullWidth: true,
    value: form[key],
    error: errors[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(key, event.target.value),
  })

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const year = form.year ? Number(form.year) : undefined
    const mileage = Number(form.mileage || 0)
    const found: typeof errors = {}
    if (!form.name.trim()) found.name = 'Give it a name'
    if (year !== undefined && !(Number.isInteger(year) && year >= 1900 && year <= new Date().getFullYear() + 1))
      found.year = 'Enter a year like 2023'
    if (!(mileage >= 0)) found.mileage = 'Enter a number, or leave it blank'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    try {
      const values = {
        ...form,
        name: form.name.trim(),
        year,
        mileage,
        assignedDriverId: form.assignedDriverId || null,
        // The server fills in the driver's name from the person picked.
        driver: '',
      }
      const saved = vehicle
        ? // Everything already saved goes along, because an update replaces the whole record.
          await dataService.updateVehicle(vehicle.id, { ...vehicle, ...values })
        : await dataService.addVehicle({ ...values, eta: 'N/A' })
      if (!saved) throw new Error('That didn’t save. Try again.')
      onSubmit(saved)
      onClose()
    } catch (error) {
      setErrors({ submit: error instanceof Error ? error.message : 'That didn’t save. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormModal isOpen={isOpen} onClose={onClose} title={vehicle ? 'Edit vehicle' : 'New vehicle'}>
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <Input label="Name" helperText="What your team calls it, like Van 1." {...text('name')} />
        <Select
          label="Who drives it?"
          fullWidth
          value={form.assignedDriverId}
          onChange={(event) => set('assignedDriverId', event.target.value)}
          disabled={driversUnavailable}
          error={driversUnavailable ? 'Your drivers didn’t load. Close this and open it again.' : undefined}
          options={[
            { value: '', label: 'Nobody yet' },
            ...drivers.map((driver) => ({ value: driver.id, label: driver.label })),
          ]}
        />
        <MoreFields
          label={vehicle ? 'Show more details' : 'Add more details'}
          hasError={!!(errors.year || errors.mileage)}
        >
          <Select
            label="Is it in use?"
            fullWidth
            value={form.status}
            onChange={(event) => set('status', event.target.value as Form['status'])}
            options={Object.entries(VEHICLE_STATUS).map(([value, label]) => ({ value, label }))}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <Select
              label="Type"
              fullWidth
              value={form.vehicleType}
              onChange={(event) => set('vehicleType', event.target.value)}
              options={Object.entries(VEHICLE_TYPES).map(([value, label]) => ({ value, label }))}
            />
            <Input
              label="Plate"
              {...text('licensePlate')}
              onChange={(event) => set('licensePlate', event.target.value.toUpperCase())}
            />
            <Input label="Year" inputMode="numeric" {...text('year')} />
            <Input label="Mileage" inputMode="numeric" {...text('mileage')} />
          </div>
          <Input label="Where is it kept?" {...text('location')} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Last service" type="date" {...text('lastService')} />
            <Input label="Next service" type="date" {...text('nextService')} />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-lg">
            <input
              type="checkbox"
              checked={form.maintenanceDue}
              onChange={(event) => set('maintenanceDue', event.target.checked)}
              className="h-6 w-6 accent-deep"
            />
            It needs a service now
          </label>
        </MoreFields>
        {errors.submit && (
          <p role="alert" className={errorClass}>
            {errors.submit}
          </p>
        )}
        <Button type="submit" size="lg" loading={saving}>
          {vehicle ? 'Save changes' : 'Add vehicle'}
        </Button>
      </form>
    </FormModal>
  )
}
