import { useEffect, useState } from 'react'
import FormModal from './FormModal'
import { Button } from './ui/Button'
import { Input, Select, TextArea } from './ui/Input'
import { MoreFields } from './ui/MoreFields'
import { errorClass } from './ui/fields'
import * as dataService from '../services/dataServiceWithSync'
import * as recentItems from '../services/recentItems'
import { CLIENT_TYPES, DELIVERY_FREQUENCIES } from '../lib/clientWords'

type Client = dataService.Client

interface ClientFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (client: Client) => void
  client?: Client | null
}

const toForm = (client?: Client | null) => ({
  name: client?.name ?? '',
  address: client?.address ?? '',
  phone: client?.phone ?? '',
  dropoffInstructions: client?.dropoffInstructions ?? '',
  parkingInstructions: client?.parkingInstructions ?? '',
  accessCodes: client?.accessCodes?.join(', ') ?? '',
  securityNotes: client?.securityNotes ?? '',
  specialRequirements: client?.specialRequirements?.join(', ') ?? '',
  businessHours: client?.businessHours ?? '',
  contactName: client?.contactPerson?.name ?? '',
  contactPhone: client?.contactPerson?.phone ?? '',
  contactEmail: client?.contactPerson?.email ?? '',
  contactDepartment: client?.contactPerson?.department ?? '',
  contactAvailability: client?.contactPerson?.availability ?? '',
  businessName: client?.businessName ?? '',
  type: client?.type ?? ('other' as Client['type']),
  email: client?.email ?? '',
  website: client?.website ?? '',
  deliveryFrequency: client?.deliveryFrequency ?? ('as-needed' as NonNullable<Client['deliveryFrequency']>),
  notes: client?.notes ?? '',
})
type Form = ReturnType<typeof toForm>
type TextField = Exclude<keyof Form, 'type' | 'deliveryFrequency'>

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
const split = (value: string) =>
  value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
/** An empty box is saved as nothing. */
const filled = (value: string) => value.trim() || undefined

/** A name and an address are enough. What drivers need at the door, and the rest, is one tap away. */
export default function ClientFormModal({ isOpen, onClose, onSubmit, client }: ClientFormModalProps) {
  const [form, setForm] = useState<Form>(() => toForm(client))
  const [errors, setErrors] = useState<Partial<Record<keyof Form | 'submit', string>>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setForm(toForm(client))
    setErrors({})
  }, [isOpen, client])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }
  const text = (key: TextField) => ({
    fullWidth: true,
    value: form[key],
    error: errors[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, event.target.value),
  })

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const found: typeof errors = {}
    if (!form.name.trim()) found.name = 'Say who it is'
    if (!form.address.trim()) found.address = 'Add the street address'
    if (form.email.trim() && !isEmail(form.email.trim())) found.email = 'That email doesn’t look right'
    if (form.contactEmail.trim() && !isEmail(form.contactEmail.trim()))
      found.contactEmail = 'That email doesn’t look right'
    if (form.contactName.trim() === '' && (form.contactPhone || form.contactEmail || form.contactDepartment))
      found.contactName = 'Add the person’s name too'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    try {
      const values = {
        name: form.name.trim(),
        address: form.address.trim(),
        phone: filled(form.phone),
        dropoffInstructions: filled(form.dropoffInstructions),
        parkingInstructions: filled(form.parkingInstructions),
        accessCodes: split(form.accessCodes),
        securityNotes: filled(form.securityNotes),
        specialRequirements: split(form.specialRequirements),
        businessHours: filled(form.businessHours),
        contactPerson: form.contactName.trim()
          ? {
              name: form.contactName.trim(),
              phone: filled(form.contactPhone),
              email: filled(form.contactEmail),
              department: filled(form.contactDepartment),
              availability: filled(form.contactAvailability),
            }
          : undefined,
        businessName: filled(form.businessName),
        type: form.type,
        email: filled(form.email),
        website: filled(form.website),
        deliveryFrequency: form.deliveryFrequency,
        notes: filled(form.notes),
      }
      const saved = client
        ? // Everything already saved goes along, because an update replaces the whole record.
          await dataService.updateClient(client.id, { ...client, ...values })
        : await dataService.addClient(values)
      if (!saved) throw new Error('That didn’t save. Try again.')
      recentItems.addRecentClient({ name: values.name, businessName: form.businessName, type: form.type })
      onSubmit(saved)
      onClose()
    } catch (error) {
      setErrors({ submit: error instanceof Error ? error.message : 'That didn’t save. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormModal isOpen={isOpen} onClose={onClose} title={client ? 'Edit client' : 'New client'}>
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <Input label="Name" helperText="The business or person you deliver to." maxLength={200} {...text('name')} />
        <Input label="Street address" autoComplete="off" maxLength={500} {...text('address')} />
        <Input label="Phone" type="tel" maxLength={40} {...text('phone')} />
        <MoreFields
          label={client ? 'Show door notes and codes' : 'Add door notes and codes'}
          open={!!client && !!(client.dropoffInstructions || client.parkingInstructions || client.accessCodes?.length)}
        >
          <TextArea label="At the door" rows={2} {...text('dropoffInstructions')} />
          <TextArea label="Parking" rows={2} {...text('parkingInstructions')} />
          <Input label="Door codes" helperText="Put a comma between codes." {...text('accessCodes')} />
          <Input label="Security notes" {...text('securityNotes')} />
          <Input label="Special needs" helperText="Put a comma between them." {...text('specialRequirements')} />
          <Input label="Opening hours" {...text('businessHours')} />
        </MoreFields>
        <MoreFields
          label={client ? 'Show more details' : 'Add more details'}
          hasError={!!(errors.email || errors.contactEmail || errors.contactName)}
        >
          <Input label="Person to ask for" {...text('contactName')} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Their phone" type="tel" {...text('contactPhone')} />
            <Input label="Their email" type="email" {...text('contactEmail')} />
            <Input label="Their department" {...text('contactDepartment')} />
            <Input label="Best time to reach them" {...text('contactAvailability')} />
          </div>
          <Input
            label="Full business name"
            helperText="If it’s different from the name above."
            {...text('businessName')}
          />
          <Select
            label="Type"
            fullWidth
            value={form.type}
            onChange={(event) => set('type', event.target.value as Form['type'])}
            options={Object.entries(CLIENT_TYPES).map(([value, label]) => ({ value, label }))}
          />
          <Input label="Email" type="email" {...text('email')} />
          <Input label="Website" type="url" {...text('website')} />
          <Select
            label="How often do you deliver?"
            fullWidth
            value={form.deliveryFrequency}
            onChange={(event) => set('deliveryFrequency', event.target.value as Form['deliveryFrequency'])}
            options={Object.entries(DELIVERY_FREQUENCIES).map(([value, label]) => ({ value, label }))}
          />
          <TextArea label="Notes" rows={3} {...text('notes')} />
        </MoreFields>
        {errors.submit && (
          <p role="alert" className={errorClass}>
            {errors.submit}
          </p>
        )}
        <Button type="submit" size="lg" loading={saving}>
          {client ? 'Save changes' : 'Add client'}
        </Button>
      </form>
    </FormModal>
  )
}
