import { useEffect, useState } from 'react'
import FormModal from './FormModal'
import AutocompleteInput from './AutocompleteInput'
import { Button } from './ui/Button'
import { Input, Select, TextArea } from './ui/Input'
import { MoreFields } from './ui/MoreFields'
import { errorClass, labelClass } from './ui/fields'
import { localDateOnly } from '../lib/dateOnly'
import * as dataService from '../services/dataServiceWithSync'
import * as recentItems from '../services/recentItems'

interface MaintenanceTaskFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (task: dataService.MaintenanceTask) => void
  task?: dataService.MaintenanceTask | null
  vehicles?: dataService.Vehicle[]
}

const MAINTENANCE_TYPES = [
  'Oil change',
  'Brake inspection',
  'Tire rotation',
  'Air filter replacement',
  'Battery check',
  'Transmission service',
  'Coolant flush',
  'Spark plug replacement',
  'Belt inspection',
  'Fluid check',
  'Safety inspection',
  'General maintenance',
]

const PRIORITIES = [
  { value: 'low', label: 'It can wait' },
  { value: 'medium', label: 'Normal' },
  { value: 'high', label: 'Urgent' },
]

function toForm(task?: dataService.MaintenanceTask | null) {
  const nextWeek = new Date()
  nextWeek.setDate(nextWeek.getDate() + 7)
  return {
    vehicle: task?.vehicle ?? '',
    type: task?.type ?? '',
    dueDate: task?.dueDate ?? localDateOnly(nextWeek),
    priority: task?.priority ?? ('medium' as dataService.MaintenanceTask['priority']),
    serviceProvider: task?.serviceProvider ?? '',
    costEstimate: task?.costEstimate?.toString() ?? '',
    estimatedDuration: task?.estimatedDuration ?? '',
    partsNeeded: task?.partsNeeded?.join(', ') ?? '',
    notes: task?.notes ?? '',
  }
}
type Form = ReturnType<typeof toForm>

/** Which vehicle, what it needs and by when. The rest waits behind "Add more details". */
export default function MaintenanceTaskFormModal({
  isOpen,
  onClose,
  onSubmit,
  task,
  vehicles = [],
}: MaintenanceTaskFormModalProps) {
  const [form, setForm] = useState<Form>(() => toForm(task))
  const [recents, setRecents] = useState<recentItems.RecentItems>(recentItems.getRecentItems())
  const [errors, setErrors] = useState<Partial<Record<keyof Form | 'submit', string>>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setRecents(recentItems.getRecentItems())
    setForm(toForm(task))
    setErrors({})
  }, [isOpen, task])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const cost = form.costEstimate.trim() ? Number(form.costEstimate) : undefined
    const found: typeof errors = {}
    if (!form.vehicle.trim()) found.vehicle = 'Say which vehicle it’s for'
    if (!form.type.trim()) found.type = 'Say what it needs'
    if (!form.dueDate) found.dueDate = 'Pick a day'
    if (cost !== undefined && !(cost >= 0)) found.costEstimate = 'Enter a number, or leave it blank'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    try {
      const values = {
        vehicle: form.vehicle.trim(),
        type: form.type.trim(),
        dueDate: form.dueDate,
        priority: form.priority,
        notes: form.notes,
        estimatedDuration: form.estimatedDuration,
        serviceProvider: form.serviceProvider,
        partsNeeded: form.partsNeeded
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean),
        costEstimate: cost,
      }
      const saved = task
        ? // A blank cost has to be sent as null, or the old one stays.
          await dataService.updateMaintenanceTask(task.id, {
            ...values,
            costEstimate: (cost ?? null) as number | undefined,
          })
        : await dataService.addMaintenanceTask(values)
      if (!saved) throw new Error('That didn’t save. Try again.')
      recentItems.addRecentMaintenance({ vehicle: values.vehicle, type: values.type })
      onSubmit(saved)
      onClose()
    } catch (error) {
      setErrors({ submit: error instanceof Error ? error.message : 'That didn’t save. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormModal isOpen={isOpen} onClose={onClose} title={task ? `Edit ${task.vehicle}` : 'New maintenance'}>
      <form onSubmit={submit} className="grid gap-5" noValidate>
        {!task && (
          <div>
            <p className={labelClass}>Which vehicle?</p>
            <AutocompleteInput
              ariaLabel="Which vehicle?"
              value={form.vehicle}
              onChange={(value) => set('vehicle', value)}
              recentItems={recents.vehicleNames}
              suggestions={vehicles.map((vehicle) => vehicle.name)}
            />
            {errors.vehicle && <p className={errorClass}>{errors.vehicle}</p>}
          </div>
        )}
        <div>
          <p className={labelClass}>What does it need?</p>
          <AutocompleteInput
            ariaLabel="What does it need?"
            value={form.type}
            onChange={(value) => set('type', value)}
            recentItems={recents.maintenanceTypes}
            suggestions={MAINTENANCE_TYPES}
          />
          {errors.type && <p className={errorClass}>{errors.type}</p>}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="By when?"
            type="date"
            fullWidth
            value={form.dueDate}
            onChange={(event) => set('dueDate', event.target.value)}
            error={errors.dueDate}
          />
          <Select
            label="How urgent?"
            fullWidth
            value={form.priority}
            onChange={(event) => set('priority', event.target.value as Form['priority'])}
            options={PRIORITIES}
          />
        </div>
        <MoreFields label={task ? 'Show more details' : 'Add more details'} hasError={!!errors.costEstimate}>
          <Input
            label="Who does the work?"
            fullWidth
            value={form.serviceProvider}
            onChange={(event) => set('serviceProvider', event.target.value)}
            helperText="The shop or the person."
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <Input
              label="Cost, in dollars"
              inputMode="decimal"
              fullWidth
              value={form.costEstimate}
              onChange={(event) => set('costEstimate', event.target.value)}
              error={errors.costEstimate}
            />
            <Input
              label="How long?"
              fullWidth
              value={form.estimatedDuration}
              onChange={(event) => set('estimatedDuration', event.target.value)}
              helperText="Like 2 hours."
            />
          </div>
          <Input
            label="Parts"
            fullWidth
            value={form.partsNeeded}
            onChange={(event) => set('partsNeeded', event.target.value)}
            helperText="Put a comma between parts."
          />
          <TextArea
            label="Notes"
            fullWidth
            rows={3}
            value={form.notes}
            onChange={(event) => set('notes', event.target.value)}
          />
        </MoreFields>
        {errors.submit && (
          <p role="alert" className={errorClass}>
            {errors.submit}
          </p>
        )}
        <Button type="submit" size="lg" loading={saving}>
          {task ? 'Save changes' : 'Add maintenance'}
        </Button>
      </form>
    </FormModal>
  )
}
