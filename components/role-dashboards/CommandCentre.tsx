import Link from 'next/link'
import { ChevronRight, MapPin, Navigation } from 'lucide-react'
import type { Vehicle, Delivery, MaintenanceTask } from '@/services/apiService'
import type { DashboardToday } from '@/lib/dashboardContract'
import { localDateOnly } from '@/lib/dateOnly'

export interface CommandCentreData {
  vehicles: Vehicle[]
  deliveries: Delivery[]
  maintenance: MaintenanceTask[]
}
export interface CommandCentreProps extends CommandCentreData {
  partial: boolean
  retry: () => void
  decisions: string[]
  actions: Array<{ label: string; href: string }>
  availability: Record<'vehicles' | 'deliveries' | 'maintenance', boolean>
  totals: Record<'vehicles' | 'deliveries' | 'maintenance', number | null>
  /** Sources the role may not view; not an outage. */ restricted?: Partial<
    Record<'vehicles' | 'deliveries' | 'maintenance', boolean>
  >
  /** Today's numbers for this workspace (for a driver, their own stops). */
  today?: DashboardToday | null
}

function todayLabel(now: Date = new Date()) {
  return now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

export function CommandShell({
  title,
  partial,
  retry,
  availability,
  restricted,
  children,
}: {
  title: string
  partial: boolean
  retry: () => void
  availability?: CommandCentreProps['availability']
  restricted?: CommandCentreProps['restricted']
  children: React.ReactNode
}) {
  const unavailable = availability
    ? Object.entries(availability)
        .filter(([name, ok]) => !ok && !restricted?.[name as keyof typeof availability])
        .map(([name]) => name)
    : []
  return (
    <div className="mx-auto max-w-7xl space-y-6 overflow-x-hidden">
      <header>
        <h1 className="text-2xl font-bold text-slate-950">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{todayLabel()}</p>
      </header>
      {partial && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <span>
            Some dashboard data could not be loaded.
            {unavailable.length ? ` Unavailable: ${unavailable.join(', ')}.` : ''}
          </span>
          <button
            className="min-h-[44px] rounded-lg border border-amber-700 px-4 font-medium"
            onClick={retry}
            aria-label="Retry loading dashboard"
          >
            Retry
          </button>
        </div>
      )}
      {children}
    </div>
  )
}

/** Deliveries that went wrong and maintenance past its due date. */
export function Exceptions({
  deliveries,
  maintenance,
  availability,
}: Pick<CommandCentreProps, 'deliveries' | 'maintenance' | 'availability'>) {
  const today = localDateOnly()
  const problems = availability.deliveries
    ? deliveries.filter((i) => i.status === ('failed' as string) || i.status === ('delayed' as string))
    : []
  const overdue = availability.maintenance
    ? maintenance.filter((i) => !i.completed && i.dueDate && String(i.dueDate).slice(0, 10) < today)
    : []
  return (
    <section aria-labelledby="attention-heading" className="rounded-xl border border-amber-200 bg-white p-4 shadow-xs">
      <h2 id="attention-heading" className="text-lg font-semibold">
        Needs attention
      </h2>
      {!availability.deliveries && !availability.maintenance ? (
        <p className="mt-3 text-sm text-slate-600">This can't be loaded right now.</p>
      ) : !problems.length && !overdue.length ? (
        <p className="mt-3 text-sm text-slate-600">Nothing needs you right now.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {problems.slice(0, 3).map((i) => (
            <li key={String(i.id)}>
              <Link
                href={`/deliveries?edit=${encodeURIComponent(String(i.id))}`}
                className="block rounded-lg bg-red-50 p-3 hover:bg-red-100"
              >
                <strong>{i.status === ('failed' as string) ? 'Delivery problem' : 'Delivery running late'}</strong>
                <span className="block text-sm">
                  {i.customer} · {i.driver || 'No driver'}
                </span>
              </Link>
            </li>
          ))}
          {overdue.slice(0, 3).map((i) => (
            <li key={String(i.id)}>
              <Link href="/maintenance?state=overdue" className="block rounded-lg bg-amber-50 p-3 hover:bg-amber-100">
                <strong>{i.type} is overdue</strong>
                <span className="block text-sm">
                  {i.vehicle} · was due {String(i.dueDate).slice(0, 10)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type TodayItem = { label: string; value: number | null | undefined; href: string; tone?: 'warn' | 'bad' | 'good' }

/** Today's numbers. Each one opens the list behind it. */
export function TodayPanel({ items }: { items: TodayItem[] }) {
  const shown = items.filter((item) => item.value !== undefined)
  if (!shown.length) return null
  const toneClass = (item: TodayItem) =>
    !item.value
      ? 'text-slate-950'
      : item.tone === 'bad'
        ? 'text-red-700'
        : item.tone === 'warn'
          ? 'text-amber-700'
          : item.tone === 'good'
            ? 'text-emerald-700'
            : 'text-slate-950'
  return (
    <section aria-labelledby="today-heading">
      <h2 id="today-heading" className="text-lg font-semibold">
        Today
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {shown.map((item) => (
          <li key={item.label}>
            <Link
              href={item.href}
              className="flex min-h-[88px] flex-col justify-between rounded-xl border bg-white p-4 hover:border-emerald-700"
            >
              <span className="text-sm text-slate-600">{item.label}</span>
              <span className={`text-2xl font-bold tabular-nums ${toneClass(item)}`}>
                {item.value === null ? '–' : item.value}
                {item.value === null && <span className="sr-only">Not available</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The numbers an owner or dispatcher checks first. */
export function workspaceTodayItems(today: DashboardToday | null | undefined): TodayItem[] {
  if (!today) return []
  return [
    { label: 'Waiting for a driver', value: today.unassigned, href: '/deliveries?status=pending', tone: 'warn' },
    { label: 'On the road', value: today.onTheRoad, href: '/deliveries?status=on-road' },
    { label: 'Problems', value: today.problems, href: '/deliveries?status=problem', tone: 'bad' },
    { label: 'Delivered today', value: today.deliveredToday, href: '/deliveries?status=delivered', tone: 'good' },
    {
      label: 'Maintenance overdue',
      value: today.maintenanceOverdue,
      href: '/maintenance?state=overdue',
      tone: 'bad',
    },
  ]
}

function stopTime(value: unknown) {
  if (!value) return null
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** A driver's stops still to do, next one first, each one tap from its page. */
export function MyStops({
  deliveries,
  availability,
  today,
}: Pick<CommandCentreProps, 'deliveries' | 'availability' | 'today'>) {
  if (!availability.deliveries)
    return (
      <section aria-labelledby="stops-heading">
        <h2 id="stops-heading" className="text-lg font-semibold">
          Your stops
        </h2>
        <p className="mt-3 text-sm text-slate-600">Your stops can't be loaded right now. Try again in a moment.</p>
      </section>
    )
  const [next, ...rest] = deliveries
  const done = today?.deliveredToday
  return (
    <section aria-labelledby="stops-heading" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="stops-heading" className="text-lg font-semibold">
          Your stops
        </h2>
        {typeof done === 'number' && done > 0 && <p className="text-sm text-emerald-700">{done} delivered today</p>}
      </div>
      {!next ? (
        <div className="rounded-xl border bg-white p-6 text-center">
          <p className="font-semibold">You're all done.</p>
          <p className="mt-1 text-sm text-slate-600">New stops show up here as soon as they're given to you.</p>
        </div>
      ) : (
        <>
          <Link
            href={`/driver/delivery/${encodeURIComponent(String(next.id))}`}
            className="block rounded-xl border-2 border-emerald-800 bg-white p-4 shadow-xs"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Next stop</p>
            <p className="mt-1 text-lg font-semibold text-slate-950">{next.customer}</p>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-700">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              {next.address}
            </p>
            {next.dropoffInstructions && (
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">{next.dropoffInstructions}</p>
            )}
            <span className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-emerald-900 font-semibold text-white">
              <Navigation className="h-4 w-4" aria-hidden="true" />
              Open stop{stopTime(next.scheduledTime) ? ` · ${stopTime(next.scheduledTime)}` : ''}
            </span>
          </Link>
          {rest.length > 0 && (
            <ol className="divide-y rounded-xl border bg-white">
              {rest.map((stop, index) => (
                <li key={String(stop.id)}>
                  <Link
                    href={`/driver/delivery/${encodeURIComponent(String(stop.id))}`}
                    className="flex min-h-[56px] items-center gap-3 px-4 py-3 hover:bg-slate-50"
                  >
                    <span className="w-6 text-sm tabular-nums text-slate-500">{index + 2}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{stop.customer}</span>
                      <span className="block truncate text-sm text-slate-600">{stop.address}</span>
                    </span>
                    {stopTime(stop.scheduledTime) && (
                      <span className="text-sm tabular-nums text-slate-600">{stopTime(stop.scheduledTime)}</span>
                    )}
                    <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {typeof today?.openStops === 'number' && today.openStops > deliveries.length && (
            <Link href="/deliveries" className="block text-center text-sm font-medium text-emerald-800">
              See all {today.openStops} stops
            </Link>
          )}
        </>
      )}
    </section>
  )
}

export function FleetTotals({ totals, restricted }: Pick<CommandCentreProps, 'totals' | 'restricted'>) {
  return (
    <section aria-labelledby="totals-heading">
      <h2 id="totals-heading" className="text-lg font-semibold">
        Fleet totals
      </h2>
      <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(
          [
            ['Vehicles', totals.vehicles, 'vehicles'],
            ['Deliveries', totals.deliveries, 'deliveries'],
            ['Maintenance', totals.maintenance, 'maintenance'],
          ] as const
        )
          .filter(([, , key]) => !restricted?.[key])
          .map(([label, value]) => (
            <div className="rounded-xl border bg-white p-4" key={label}>
              <dt className="text-sm text-slate-600">{label}</dt>
              <dd className="text-2xl font-bold">{value === null ? 'Unavailable' : value}</dd>
            </div>
          ))}
      </dl>
    </section>
  )
}

/** Shortcuts to the pages this role uses most. */
export function DecisionActions({ actions }: Pick<CommandCentreProps, 'actions'>) {
  if (!actions.length) return null
  return (
    <section aria-labelledby="shortcuts-heading" className="rounded-xl border bg-white p-4">
      <h2 id="shortcuts-heading" className="text-lg font-semibold">
        Shortcuts
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {actions.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="flex min-h-[44px] items-center rounded-lg border px-4 font-medium hover:border-emerald-700"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  )
}
