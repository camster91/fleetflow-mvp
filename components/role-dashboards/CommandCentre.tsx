import Link from 'next/link'
import { ChevronRight, Navigation } from 'lucide-react'
import type { Vehicle, Delivery, MaintenanceTask } from '@/services/apiService'
import type { DashboardToday } from '@/lib/dashboardContract'
import { daysOverdue, overdueTasks } from '@/lib/maintenanceDue'
import { isAfterToday, stopTime } from '@/lib/stops'

export interface CommandCentreData {
  vehicles: Vehicle[]
  deliveries: Delivery[]
  maintenance: MaintenanceTask[]
}
export interface CommandCentreProps extends CommandCentreData {
  partial: boolean
  retry: () => void
  /** Load again without clearing the page. */
  refresh: () => Promise<void>
  availability: Record<'vehicles' | 'deliveries' | 'maintenance', boolean>
  totals: Record<'vehicles' | 'deliveries' | 'maintenance', number | null>
  /** Sources the role may not view; not an outage. */ restricted?: Partial<
    Record<'vehicles' | 'deliveries' | 'maintenance', boolean>
  >
  /** Today's numbers for this workspace (for a driver, their own stops). */
  today?: DashboardToday | null
}

export function todayLabel(now: Date = new Date()) {
  return now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

/** Part of the page couldn't be loaded: say which part, and offer to try again. */
export function PartialNotice({
  availability,
  restricted,
  retry,
}: Pick<CommandCentreProps, 'availability' | 'restricted' | 'retry'>) {
  const unavailable = Object.entries(availability)
    .filter(([name, ok]) => !ok && !restricted?.[name as keyof typeof availability])
    .map(([name]) => name)
  return (
    <div
      role="alert"
      className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-100 px-5 py-3"
    >
      <span>
        Some of this page could not be loaded.
        {unavailable.length ? ` Missing: ${unavailable.join(', ')}.` : ''}
      </span>
      <button className="min-h-11 font-semibold underline underline-offset-4" onClick={retry}>
        Try again
      </button>
    </div>
  )
}

/** Maintenance past its due date, for people who look after vehicles. */
export function OverdueMaintenance({
  maintenance,
  availability,
}: Pick<CommandCentreProps, 'maintenance' | 'availability'>) {
  const overdue = availability.maintenance ? overdueTasks(maintenance) : []
  if (!overdue.length) return null
  return (
    <section aria-labelledby="attention-heading" className="mt-7">
      <h2 id="attention-heading" className="mb-1.5 text-[1.3rem] font-bold tracking-[-0.015em]">
        Needs you
      </h2>
      <ul>
        {overdue.map((task) => (
          <li key={task.id}>
            <Link
              href="/maintenance?state=overdue"
              className="-mx-3.5 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 hover:bg-tint"
            >
              <span className="min-w-0">
                <span className="block truncate text-[1.15rem] font-semibold leading-snug">{task.type}</span>
                <span className="block text-base leading-snug text-slate-500">{task.vehicle}</span>
              </span>
              <span className="shrink-0 font-semibold text-late">
                {daysOverdue(task)} {daysOverdue(task) === 1 ? 'day' : 'days'} late
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const dayOf = (stop: Delivery) =>
  new Date(String(stop.scheduledTime)).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })

const stopLink = (stop: Delivery) => `/driver/delivery/${encodeURIComponent(String(stop.id))}`

/** A driver's stops still to do. The next one fills the screen; the rest wait below it. */
export function MyStops({
  deliveries,
  availability,
  today,
}: Pick<CommandCentreProps, 'deliveries' | 'availability' | 'today'>) {
  // Today's stops in the order they were planned, then the ones for another day.
  const later = deliveries.filter((stop) => isAfterToday(stop))
  const [next, ...rest] = [...deliveries.filter((stop) => !isAfterToday(stop)), ...later]
  const restToday = rest.filter((stop) => !isAfterToday(stop))
  const restLater = rest.filter((stop) => isAfterToday(stop))
  const done = today?.deliveredToday ?? 0
  const total = done + (today?.openStops ?? deliveries.length) - later.length
  const dark = '-mx-5 -mt-6 bg-deep px-5 pb-7 pt-3 text-white lg:m-0 lg:max-w-xl lg:rounded-[26px] lg:p-8'

  if (!availability.deliveries)
    return (
      <section className={dark}>
        <h1 className="text-4xl font-bold leading-none tracking-[-0.04em]">Your stops can&apos;t be loaded</h1>
        <p className="mt-3 text-lg text-blue-200">Check your connection and try again in a moment.</p>
      </section>
    )
  if (!next)
    return (
      <section className={dark}>
        <p className="text-lg text-blue-200">{done > 0 ? `${done} delivered today` : todayLabel()}</p>
        <h1 className="mt-2 text-balance text-[2.6rem] font-bold leading-none tracking-[-0.045em]">
          {done > 0 ? 'All done. Nice work.' : 'No stops yet'}
        </h1>
        <p className="mt-3 text-lg text-blue-200">New stops show up here as soon as they&apos;re given to you.</p>
      </section>
    )
  const time = stopTime(next.scheduledTime)
  const day = isAfterToday(next) ? `, ${dayOf(next)}` : ''
  const list = (id: string, title: string, stops: Delivery[]) =>
    stops.length > 0 && (
      <section className="mt-6" aria-labelledby={id}>
        <h2 id={id} className="mb-1.5 text-[1.3rem] font-bold tracking-[-0.015em]">
          {title}
        </h2>
        <ol>
          {stops.map((stop) => (
            <li key={stop.id}>
              <Link
                href={stopLink(stop)}
                className="-mx-3.5 grid min-h-[60px] grid-cols-[5.1rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3.5 py-2.5 hover:bg-tint"
              >
                <span className="font-semibold leading-tight tabular-nums">
                  {isAfterToday(stop) && <span className="block text-base font-normal">{dayOf(stop)}</span>}
                  {stopTime(stop.scheduledTime) ?? 'Any time'}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[1.15rem] font-semibold leading-snug">{stop.customer}</span>
                  <span className="block truncate text-base leading-snug text-slate-500">{stop.address}</span>
                </span>
                <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    )
  return (
    <div className="lg:max-w-xl">
      <section className={dark} aria-labelledby="next-heading">
        <div className="flex justify-between gap-4 text-lg text-blue-200">
          <p>
            Next stop{day}
            {time ? `, by ${time}` : ''}
          </p>
          {total > 0 && (
            <p>
              {done} of {total} done
            </p>
          )}
        </div>
        <h1
          id="next-heading"
          className="mb-3 mt-2 text-balance break-words text-[2.75rem] font-bold leading-[0.98] tracking-[-0.045em]"
        >
          {next.customer}
        </h1>
        <p className="text-[1.4rem] leading-snug tracking-[-0.015em]">{next.address}</p>
        {next.dropoffInstructions && (
          <p className="mt-4 line-clamp-3 text-lg leading-snug">
            <span className="block text-base text-blue-300">At the door</span>
            {next.dropoffInstructions}
          </p>
        )}
        <Link
          href={stopLink(next)}
          className="mt-6 flex min-h-16 items-center justify-center gap-2.5 rounded-full bg-go text-xl font-semibold text-deep hover:bg-go-strong"
        >
          <Navigation className="h-5 w-5" aria-hidden="true" />
          Open this stop
        </Link>
      </section>
      {list('rest-heading', 'The rest of your day', restToday)}
      {list('later-heading', 'After today', restLater)}
      {typeof today?.openStops === 'number' && today.openStops > deliveries.length && (
        <Link href="/deliveries" className="mt-4 inline-flex min-h-11 items-center font-semibold underline">
          See all {today.openStops} stops
        </Link>
      )}
    </div>
  )
}
