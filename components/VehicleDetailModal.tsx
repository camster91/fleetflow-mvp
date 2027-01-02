import { useEffect, useState } from 'react'
import FormModal from './FormModal'
import { Facts } from './Facts'
import { Button } from './ui/Button'
import { VEHICLE_STATUS, vehicleKind } from '../lib/vehicleWords'
import type { Vehicle } from '../services/apiService'

interface MaintenanceTask {
  id: string
  title: string
  dueDate: string
  completed: boolean
  completedDate: string | null
}

interface VehicleDetailModalProps {
  isOpen: boolean
  onClose: () => void
  vehicle: Vehicle | null
  onEdit?: () => void
  onDelete?: () => void
}

/** Service dates are calendar days, so they are shown as the day that was saved, in any time zone. */
const day = (iso: string | null | undefined) =>
  iso
    ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : ''

/** Everything about one vehicle on one page: what it is, who drives it and the work it needs. */
export default function VehicleDetailModal({ isOpen, onClose, vehicle, onEdit, onDelete }: VehicleDetailModalProps) {
  const [tasks, setTasks] = useState<MaintenanceTask[] | null>(null)
  const [email, setEmail] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!isOpen || !vehicle?.id) return
    let active = true
    setTasks(null)
    setEmail('')
    setFailed(false)
    fetch(`/api/vehicles/${vehicle.id}/details`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
      .then((data) => {
        if (!active) return
        setTasks(data.maintenanceTasks ?? [])
        setEmail(data.driverUser?.email ?? '')
      })
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [isOpen, vehicle?.id])

  if (!isOpen || !vehicle) return null
  const open = tasks?.filter((task) => !task.completed) ?? []
  const done = tasks?.filter((task) => task.completed) ?? []

  return (
    <FormModal isOpen onClose={onClose} title={vehicle.name}>
      <Facts
        items={[
          [
            'Driver',
            vehicle.driver ? (
              <>
                {vehicle.driver}
                {email && (
                  <a href={`mailto:${email}`} className="block text-base underline underline-offset-4">
                    {email}
                  </a>
                )}
              </>
            ) : (
              'Nobody yet'
            ),
          ],
          ['Status', VEHICLE_STATUS[vehicle.status] ?? vehicle.status],
          ['Vehicle', [vehicle.year, vehicleKind(vehicle)].filter(Boolean).join(' ')],
          [
            'Where it is',
            vehicle.location && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(vehicle.location)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                {vehicle.location}
              </a>
            ),
          ],
          ['Arriving', vehicle.eta && vehicle.eta !== 'N/A' ? vehicle.eta : ''],
          ['Mileage', vehicle.mileage ? vehicle.mileage.toLocaleString() : ''],
          ['Last service', day(vehicle.lastService)],
          ['Next service', day(vehicle.nextService)],
        ]}
      />

      <h3 className="mb-1 mt-8 text-xl font-bold tracking-tight">Maintenance</h3>
      {vehicle.maintenanceDue && <p className="font-semibold text-late">This vehicle needs a service.</p>}
      {failed ? (
        <p role="alert" className="text-slate-600">
          The maintenance list didn’t load. Close this and open it again.
        </p>
      ) : tasks === null ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : tasks.length === 0 ? (
        !vehicle.maintenanceDue && <p className="text-slate-600">Nothing planned.</p>
      ) : (
        <ul>
          {[...open, ...done].map((task) => (
            <li key={task.id} className="flex items-baseline justify-between gap-4 py-2 text-lg">
              <span className={task.completed ? 'text-slate-500' : 'font-semibold'}>{task.title}</span>
              <span className="shrink-0 text-base text-slate-500">
                {task.completed ? `Done ${day(task.completedDate)}` : `Due ${day(task.dueDate)}`}
              </span>
            </li>
          ))}
        </ul>
      )}

      {(onEdit || onDelete) && (
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {onEdit && (
            <Button variant="secondary" onClick={onEdit}>
              Edit
            </Button>
          )}
          {onDelete && (
            <button type="button" onClick={onDelete} className="min-h-11 px-3 font-semibold text-late underline">
              Delete
            </button>
          )}
        </div>
      )}
    </FormModal>
  )
}
