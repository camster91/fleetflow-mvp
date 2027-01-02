import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Navigation, X } from 'lucide-react'
import * as api from '@/services/apiService'
import type { Delivery, DriverOption } from '@/services/apiService'
import { DeliveryTimeline } from '@/components/DeliveryTimeline'
import { Button } from '@/components/ui/Button'
import { STOP_WORDS, stopKind, stopTime } from '@/lib/stops'

interface StopPanelProps {
  stop: Delivery
  canManage: boolean
  /** Only the owner and admins can add people to the team. */
  canInvite: boolean
  onClose: () => void
  onAssign: (stop: Delivery, driver: DriverOption) => Promise<void>
  onDeliver: (stop: Delivery) => Promise<void>
  onEdit: (stop: Delivery) => void
  onDelete: (stop: Delivery) => void
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="whitespace-pre-line text-lg leading-snug">{children}</dd>
    </div>
  )
}

const textButton = 'min-h-11 font-semibold underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900'

/** Everything about one delivery, with the one thing to do next on top. */
export function StopPanel({
  stop,
  canManage,
  canInvite,
  onClose,
  onAssign,
  onDeliver,
  onEdit,
  onDelete,
}: StopPanelProps) {
  const kind = stopKind(stop)
  const finished = kind === 'done' || kind === 'cancelled'
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [drivers, setDrivers] = useState<DriverOption[] | null>(null)
  const [driversFailed, setDriversFailed] = useState(false)
  const needsDrivers = canManage && !finished && (kind === 'open' || picking)

  useEffect(() => {
    if (!needsDrivers || drivers) return
    let active = true
    api
      .getDrivers()
      .then((list) => active && setDrivers(list))
      .catch(() => active && setDriversFailed(true))
    return () => {
      active = false
    }
  }, [needsDrivers, drivers])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    await action()
    setBusy(false)
    setPicking(false)
  }

  const when = stop.scheduledTime ? new Date(stop.scheduledTime) : null
  const today = when?.toDateString() === new Date().toDateString()
  const contact = stop.contactPerson
  const facts: [string, ReactNode][] = []
  if (stop.dropoffInstructions) facts.push(['At the door', stop.dropoffInstructions])
  if (stop.parkingInstructions) facts.push(['Parking', stop.parkingInstructions])
  if (stop.accessCodes?.length) facts.push(['Access codes', stop.accessCodes.join(', ')])
  if (contact?.name || contact?.phone)
    facts.push([
      'Contact',
      <>
        {contact.name}{' '}
        {contact.phone && (
          <a href={`tel:${contact.phone}`} className="underline underline-offset-4">
            {contact.phone}
          </a>
        )}
      </>,
    ])
  if (stop.businessHours) facts.push(['Open', stop.businessHours])
  if (stop.securityNotes) facts.push(['Security', stop.securityNotes])
  if (stop.notes) facts.push(['Notes', stop.notes])

  return (
    <div className="grid gap-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`font-semibold ${kind === 'late' || kind === 'problem' ? 'text-late' : 'text-slate-600'}`}>
            {STOP_WORDS[kind]}
          </p>
          <h2 className="mt-1 text-balance break-words text-[2.1rem] font-bold leading-[1.04] tracking-[-0.035em]">
            {stop.customer}
          </h2>
          <p className="mt-1.5 text-lg leading-snug">{stop.address}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 -mt-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-black/5"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      <dl className="flex flex-wrap gap-x-7 gap-y-2 [&_dd]:text-xl [&_dd]:font-semibold">
        <Fact
          label={
            when && !today ? when.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : 'Time'
          }
        >
          {stopTime(stop.scheduledTime) ?? 'Any time'}
        </Fact>
        <Fact label="Items">{stop.items}</Fact>
        <Fact label="Driver">{stop.driver || 'Nobody yet'}</Fact>
      </dl>

      {needsDrivers && (
        <div>
          <h3 className="mb-2.5 font-semibold">Who is taking it?</h3>
          {driversFailed ? (
            <p role="alert" className="text-late">
              The driver list didn&apos;t load. Close this and open it again.
            </p>
          ) : !drivers ? (
            <p className="text-slate-500">Loading drivers…</p>
          ) : drivers.length === 0 ? (
            <p>
              You have no drivers yet.{' '}
              {canInvite ? (
                <Link href="/team/invite" className="font-semibold underline underline-offset-4">
                  Add a driver
                </Link>
              ) : (
                'Ask the owner or an admin to add one.'
              )}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {drivers.map((driver) => (
                <button
                  key={driver.id}
                  type="button"
                  disabled={busy}
                  aria-pressed={driver.id === stop.assignedDriverId}
                  onClick={() => void run(() => onAssign(stop, driver))}
                  className="inline-flex min-h-[46px] items-center rounded-full bg-tint px-[18px] font-semibold hover:bg-go disabled:opacity-60 aria-pressed:bg-deep aria-pressed:text-white min-[1100px]:bg-white min-[1100px]:hover:bg-go min-[1100px]:aria-pressed:bg-deep"
                >
                  {driver.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2.5">
        {canManage && !finished && kind !== 'open' && (
          <Button loading={busy} className="flex-1" onClick={() => void run(() => onDeliver(stop))}>
            Mark delivered
          </Button>
        )}
        <a
          href={`https://maps.google.com/?q=${encodeURIComponent(stop.address)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-tint px-5 font-semibold hover:bg-blue-100 min-[1100px]:bg-white"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          Directions
        </a>
      </div>

      {facts.length > 0 && (
        <dl className="grid gap-4">
          {facts.map(([label, value]) => (
            <Fact key={label} label={label}>
              {value}
            </Fact>
          ))}
        </dl>
      )}

      <div>
        <button
          type="button"
          aria-expanded={showHistory}
          onClick={() => setShowHistory(!showHistory)}
          className={textButton}
        >
          {showHistory ? 'Hide history' : 'History'}
        </button>
        {showHistory && (
          <div className="mt-3">
            <DeliveryTimeline deliveryId={stop.id} />
          </div>
        )}
      </div>

      {canManage && (
        <footer className="flex flex-wrap gap-x-5">
          {!finished && kind !== 'open' && (
            <button type="button" className={textButton} onClick={() => setPicking(!picking)}>
              Change driver
            </button>
          )}
          <button type="button" className={textButton} onClick={() => onEdit(stop)}>
            Edit
          </button>
          <button type="button" className={`${textButton} text-late`} onClick={() => onDelete(stop)}>
            Delete
          </button>
        </footer>
      )}
    </div>
  )
}
