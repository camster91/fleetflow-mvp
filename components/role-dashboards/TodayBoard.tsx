import { useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight, Plus } from 'lucide-react'
import DeliveryFormModal from '@/components/DeliveryFormModal'
import { SidePane } from '@/components/SidePane'
import { StopPanel } from '@/components/deliveries/StopPanel'
import { StopRow } from '@/components/deliveries/StopRow'
import { useStopActions } from '@/components/deliveries/useStopActions'
import { Button, mainActionClass } from '@/components/ui/Button'
import { notify } from '@/services/notifications'
import type { Delivery, MaintenanceTask } from '@/services/apiService'
import { daysOverdue, overdueTasks } from '@/lib/maintenanceDue'
import { dayInWords, groupStops } from '@/lib/stops'
import { PartialNotice, todayLabel, type CommandCentreProps } from './CommandCentre'

function MaintenanceRow({ task }: { task: MaintenanceTask }) {
  const days = daysOverdue(task)
  return (
    <Link
      href="/maintenance?state=overdue"
      className="-mx-3.5 grid grid-cols-[5.1rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3.5 py-3 hover:bg-tint"
    >
      <span className="text-base font-semibold leading-tight text-late">
        {days} {days === 1 ? 'day' : 'days'} late
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[1.15rem] font-semibold leading-snug">{task.type}</span>
        <span className="block truncate text-base leading-snug text-slate-500">{task.vehicle}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden="true" />
    </Link>
  )
}

/** How far along each driver is, shown in the panel while nothing is open. */
function DriverProgress({ drivers }: { drivers: { name: string; done: number; total: number }[] }) {
  return (
    <section aria-labelledby="drivers-heading">
      <h2 id="drivers-heading" className="text-2xl font-bold tracking-[-0.025em]">
        Today&apos;s drivers
      </h2>
      {drivers.length === 0 ? (
        <p className="mt-2 text-slate-600">Nobody has a stop yet.</p>
      ) : (
        <ul className="mt-5 grid gap-5">
          {drivers.map((driver, index) => (
            <li key={`${driver.name}-${index}`}>
              <p className="flex justify-between gap-3 font-semibold">
                <span className="truncate">{driver.name}</span>
                <span className="shrink-0 font-normal text-slate-600">
                  {driver.done} of {driver.total}
                </span>
              </p>
              <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-blue-200" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-deep"
                  style={{ width: `${(driver.done / driver.total) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The day for an owner, dispatcher or viewer: one sentence, then one list with what needs them on top. */
export default function TodayBoard({
  deliveries,
  maintenance,
  availability,
  restricted,
  partial,
  retry,
  refresh,
  totals,
  today,
  canManage,
  canInvite,
}: CommandCentreProps & { canManage: boolean; canInvite: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ open: boolean; stop?: Delivery }>({ open: false })
  const actions = useStopActions(refresh)

  const overdue = availability.maintenance ? overdueTasks(maintenance) : []
  const groups = groupStops(deliveries)
  const selected = deliveries.find((stop) => stop.id === openId)
  const delivered = today?.deliveredToday ?? null
  const empty = availability.deliveries && deliveries.length === 0
  const words = availability.deliveries ? dayInWords(deliveries, delivered) : 'Deliveries can’t be loaded right now.'

  const row = (stop: Delivery) => (
    <StopRow
      key={stop.id}
      stop={stop}
      selected={stop.id === openId}
      canAssign={canManage}
      onOpen={(next) => setOpenId(next.id === openId ? null : next.id)}
    />
  )
  const group = (title: string, stops: Delivery[], extra?: React.ReactNode) =>
    stops.length > 0 || extra ? (
      <section className="mt-7" aria-label={title}>
        <h2 className="mb-1.5 text-[1.3rem] font-bold tracking-[-0.015em]">{title}</h2>
        {stops.map(row)}
        {extra}
      </section>
    ) : null

  return (
    <div>
      <header className="-mx-5 -mt-6 flex items-start justify-between gap-5 rounded-b-[26px] bg-deep px-5 pb-7 pt-2 text-white lg:m-0 lg:rounded-none lg:bg-transparent lg:p-0 lg:text-slate-900">
        <div>
          <p className="mb-1.5 text-blue-200 lg:text-slate-600">{todayLabel()}</p>
          <h1 className="max-w-[15em] text-balance text-[2.25rem] font-bold leading-[1.04] tracking-[-0.035em] lg:text-[2.75rem]">
            {words}
          </h1>
        </div>
        {canManage && (
          <Button
            className={mainActionClass}
            iconLeft={<Plus className="h-5 w-5" />}
            onClick={() => setForm({ open: true })}
          >
            New delivery
          </Button>
        )}
      </header>

      {partial && <PartialNotice availability={availability} restricted={restricted} retry={retry} />}

      {group(
        'Needs you',
        groups.needsYou,
        overdue.length ? overdue.map((t) => <MaintenanceRow key={t.id} task={t} />) : null
      )}
      {group('On the way', groups.onTheWay)}
      {group('Up next', groups.upNext)}
      {group('After today', groups.later)}

      {empty && (
        <div className="mt-8 max-w-md text-lg leading-snug">
          {overdue.length === 0 && <p>Nothing needs you right now.</p>}
          {canManage && (
            <p className="mt-2 text-slate-600">
              Add a stop with where it is going and what time. Your drivers see theirs on their phone.{' '}
              {canInvite && (
                <Link href="/team/invite" className="font-semibold text-slate-900 underline underline-offset-4">
                  Add a driver
                </Link>
              )}
            </p>
          )}
        </div>
      )}

      <p className="mt-7 flex flex-wrap gap-x-6">
        {!!delivered && (
          <Link
            href="/deliveries?status=delivered"
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-slate-600 hover:text-slate-900"
          >
            <Check className="h-5 w-5" aria-hidden="true" />
            {delivered} delivered today
          </Link>
        )}
        {(today?.maintenanceOverdue ?? 0) > overdue.length && availability.maintenance && (
          <Link
            href="/maintenance?state=overdue"
            className="inline-flex min-h-11 items-center font-semibold text-slate-600 hover:text-slate-900"
          >
            See all {today?.maintenanceOverdue} overdue jobs
          </Link>
        )}
        {totals.deliveries !== null && totals.deliveries > deliveries.length && (
          <Link
            href="/deliveries"
            className="inline-flex min-h-11 items-center font-semibold text-slate-600 hover:text-slate-900"
          >
            See all {totals.deliveries} stops
          </Link>
        )}
      </p>

      <SidePane label={selected ? 'Delivery' : 'Drivers'} open={!!selected} onClose={() => setOpenId(null)}>
        {selected ? (
          <StopPanel
            key={selected.id}
            stop={selected}
            canManage={canManage}
            canInvite={canInvite}
            onClose={() => setOpenId(null)}
            onAssign={actions.assign}
            onDeliver={actions.deliver}
            onEdit={(stop) => setForm({ open: true, stop })}
            onDelete={(stop) => actions.remove(stop, () => setOpenId(null))}
          />
        ) : (
          <DriverProgress drivers={today?.drivers ?? []} />
        )}
      </SidePane>

      {canManage && (
        <DeliveryFormModal
          isOpen={form.open}
          delivery={form.stop}
          onClose={() => setForm({ open: false })}
          onSubmit={async (stop) => {
            notify.success(form.stop ? `${stop.customer} saved` : `${stop.customer} added`)
            await refresh()
          }}
        />
      )}
    </div>
  )
}
