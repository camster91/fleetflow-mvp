import Link from 'next/link'
import { overdueTasks } from '@/lib/maintenanceDue'
import { OverdueMaintenance, PartialNotice, todayLabel, type CommandCentreProps } from './CommandCentre'

const dueDay = (date: string) =>
  new Date(`${String(date).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Service work, what is late first. */
export default function MaintenanceDashboard(props: CommandCentreProps) {
  const { maintenance, availability } = props
  const overdue = new Set(overdueTasks(maintenance).map((task) => task.id))
  const upcoming = availability.maintenance
    ? maintenance.filter((task) => !task.completed && !overdue.has(task.id))
    : []
  return (
    <div className="max-w-3xl">
      <p className="mb-1.5 text-slate-600">{todayLabel()}</p>
      <h1 className="text-4xl font-bold leading-none tracking-[-0.035em] lg:text-[2.75rem]">Maintenance today</h1>
      {props.partial && <PartialNotice availability={availability} restricted={props.restricted} retry={props.retry} />}
      <OverdueMaintenance maintenance={maintenance} availability={availability} />
      {upcoming.length > 0 && (
        <section className="mt-7" aria-labelledby="upcoming-heading">
          <h2 id="upcoming-heading" className="mb-1.5 text-[1.3rem] font-bold tracking-[-0.015em]">
            Coming up
          </h2>
          <ul>
            {upcoming.map((task) => (
              <li key={task.id} className="flex items-baseline justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-[1.15rem] font-semibold leading-snug">{task.type}</span>
                  <span className="block text-base leading-snug text-slate-500">{task.vehicle}</span>
                </span>
                <span className="shrink-0 tabular-nums text-slate-600">{dueDay(task.dueDate)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {availability.maintenance && !overdue.size && !upcoming.length && (
        <p className="mt-6 text-lg">Nothing needs you right now.</p>
      )}
      <Link href="/maintenance" className="mt-6 inline-flex min-h-11 items-center font-semibold underline">
        Open maintenance
      </Link>
    </div>
  )
}
