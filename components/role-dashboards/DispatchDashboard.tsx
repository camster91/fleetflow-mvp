import Link from 'next/link'
import {
  CommandShell,
  Exceptions,
  FleetTotals,
  DecisionActions,
  TodayPanel,
  workspaceTodayItems,
  type CommandCentreProps,
} from './CommandCentre'
export default function DispatchDashboard(props: CommandCentreProps) {
  const unassigned = props.availability.deliveries
    ? props.deliveries.filter((d) => !d.assignedDriverId && !d.driver && d.status === 'pending')
    : []
  return (
    <CommandShell
      title="Dispatch today"
      partial={props.partial}
      retry={props.retry}
      availability={props.availability}
      restricted={props.restricted}
    >
      <TodayPanel items={workspaceTodayItems(props.today)} />
      <Exceptions {...props} />
      <section>
        <h2 className="text-lg font-semibold">Waiting for a driver</h2>
        {!props.availability.deliveries ? (
          <p className="mt-3 text-sm text-slate-600">Delivery assignments unavailable.</p>
        ) : unassigned.length ? (
          <ul className="mt-3 space-y-2">
            {unassigned.slice(0, 5).map((d) => (
              <li key={String(d.id)}>
                <Link
                  href={`/deliveries?edit=${encodeURIComponent(String(d.id))}`}
                  className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg border bg-white p-3 hover:border-emerald-700"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{d.customer}</span>
                    <span className="block truncate text-sm text-slate-600">{d.address}</span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-emerald-800">Assign</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-600">Every delivery has a driver.</p>
        )}
      </section>
      <DecisionActions {...props} />
      <FleetTotals {...props} />
    </CommandShell>
  )
}
