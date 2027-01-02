import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Facts } from '../../components/Facts'
import ClientFormModal from '../../components/ClientFormModal'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { SkeletonTable } from '../../components/ui/Skeleton'
import * as api from '../../services/apiService'
import type { Client } from '../../services/apiService'
import { notify } from '../../services/notifications'
import { useWorkspaceRole } from '../../hooks/useWorkspaceRole'
import { canManageClients } from '../../lib/permissions'
import { CLIENT_TYPES, DELIVERY_FREQUENCIES } from '../../lib/clientWords'

const linkClass = 'underline underline-offset-4'
/** Only web addresses become links, whatever was typed in the box. */
const webAddress = (value?: string) => (value && /^https?:\/\//i.test(value) ? value : undefined)

export default function ClientDetailPage() {
  const router = useRouter()
  const { id } = router.query as { id: string }
  const [client, setClient] = useState<Client | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const { role } = useWorkspaceRole()
  const canManage = role !== null && canManageClients(role)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      setClient(await api.getClientById(id))
    } catch {
      setClient(null)
    } finally {
      setLoading(false)
    }
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  const person = client?.contactPerson
  const website = webAddress(client?.website)

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Today', href: '/dashboard' },
        { label: 'Clients', href: '/clients' },
        { label: client?.name ?? 'Client' },
      ]}
    >
      {loading && !client ? (
        <SkeletonTable rows={5} columns={2} />
      ) : !client ? (
        <EmptyState
          type="error"
          title="This client didn’t open"
          description="It may have been deleted, or the page didn’t load."
          actionLabel="Try again"
          onAction={() => void load()}
        />
      ) : (
        <>
          <PageHeader
            title={client.name}
            subtitle={client.businessName !== client.name ? client.businessName : undefined}
            actions={
              canManage && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )
            }
          />
          <div className="max-w-2xl">
            <Facts
              items={[
                [
                  'Address',
                  client.address && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(client.address)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={linkClass}
                    >
                      {client.address}
                    </a>
                  ),
                ],
                [
                  'Phone',
                  client.phone && (
                    <a href={`tel:${client.phone}`} className={linkClass}>
                      {client.phone}
                    </a>
                  ),
                ],
                ['At the door', client.dropoffInstructions],
                ['Parking', client.parkingInstructions],
                ['Opening hours', client.businessHours],
                ['Special needs', client.specialRequirements?.join(', ')],
                [
                  'Person to ask for',
                  person?.name && [person.name, person.phone, person.availability].filter(Boolean).join('\n'),
                ],
                [
                  'Email',
                  client.email && (
                    <a href={`mailto:${client.email}`} className={linkClass}>
                      {client.email}
                    </a>
                  ),
                ],
                [
                  'Website',
                  website ? (
                    <a href={website} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      {website}
                    </a>
                  ) : (
                    client.website
                  ),
                ],
                ['Type', CLIENT_TYPES[client.type] ?? client.type],
                ['How often', client.deliveryFrequency && DELIVERY_FREQUENCIES[client.deliveryFrequency]],
                [
                  'Last delivery',
                  client.lastDeliveryDate &&
                    new Date(client.lastDeliveryDate).toLocaleDateString(undefined, {
                      dateStyle: 'medium',
                      timeZone: 'UTC',
                    }),
                ],
                ['Notes', client.notes],
              ]}
            />
          </div>
          <ClientFormModal
            isOpen={editing}
            onClose={() => setEditing(false)}
            client={client}
            onSubmit={(saved) => {
              setClient(saved)
              notify.success(`${saved.name} saved`)
            }}
          />
        </>
      )}
    </DashboardLayout>
  )
}
