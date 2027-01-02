import { useState, useEffect } from 'react'

interface DeliveryEvent {
  id: string
  deliveryId: string
  status: string
  timestamp: string
  notes: string | null
  latitude: number | null
  longitude: number | null
  createdBy: string | null
}

const WORDS: Record<string, string> = {
  pending: 'Planned',
  'picked-up': 'Picked up',
  'in-transit': 'On the way',
  delivered: 'Delivered',
  delayed: 'Running late',
  failed: 'Problem',
  cancelled: 'Cancelled',
}

export function DeliveryTimeline({ deliveryId }: { deliveryId: string }) {
  const [events, setEvents] = useState<DeliveryEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!deliveryId) return
    setLoading(true)
    fetch(`/api/deliveries/${deliveryId}/events`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setEvents)
      .catch(() => setEvents([]))
      .finally(() => setLoading(false))
  }, [deliveryId])

  if (loading) return <p className="text-slate-500">Loading…</p>
  if (events.length === 0) return <p className="text-slate-500">Nothing has happened yet.</p>

  return (
    <ol>
      {events.map((event, index) => (
        <li key={event.id} className="relative pb-5 pl-6 last:pb-0">
          <span aria-hidden="true" className="absolute left-0 top-2 h-2.5 w-2.5 rounded-full bg-deep" />
          {index < events.length - 1 && (
            <span aria-hidden="true" className="absolute bottom-0 left-1 top-5 w-0.5 bg-slate-300" />
          )}
          <p className="font-semibold">{WORDS[event.status] ?? event.status}</p>
          <p className="text-sm text-slate-600">
            {new Date(event.timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
          {event.notes && <p className="mt-1 text-slate-700">{event.notes}</p>}
          {event.latitude != null && event.longitude != null && (
            <a
              href={`https://maps.google.com/?q=${event.latitude},${event.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              See where on a map
            </a>
          )}
        </li>
      ))}
    </ol>
  )
}
