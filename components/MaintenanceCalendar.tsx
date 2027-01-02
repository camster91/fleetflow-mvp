import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SkeletonTable } from './ui/Skeleton'
import { localDateOnly } from '../lib/dateOnly'
import { overdueTasks } from '../lib/maintenanceDue'
import type { MaintenanceTask } from '../services/apiService'

interface Props {
  month: Date
  onMonthChange: (month: Date) => void
  tasks: MaintenanceTask[]
  loading: boolean
  onOpen: (task: MaintenanceTask) => void
}

const arrowClass = 'inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-tint'

/** One month with each task on the day it is due. */
export function MaintenanceCalendar({ month, onMonthChange, tasks, loading, onOpen }: Props) {
  const year = month.getFullYear()
  const index = month.getMonth()
  const daysInMonth = new Date(year, index + 1, 0).getDate()
  const firstWeekday = new Date(year, index, 1).getDay()
  const today = localDateOnly()
  const late = new Set(overdueTasks(tasks).map((task) => task.id))

  return (
    <section aria-label="Calendar">
      <div className="mb-3 flex items-center gap-1">
        <h2 className="mr-auto text-2xl font-bold tracking-tight">
          {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </h2>
        <button
          type="button"
          onClick={() => onMonthChange(new Date())}
          className="min-h-11 rounded-full px-4 font-medium hover:bg-tint"
        >
          This month
        </button>
        <button
          type="button"
          aria-label="Month before"
          onClick={() => onMonthChange(new Date(year, index - 1))}
          className={arrowClass}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Month after"
          onClick={() => onMonthChange(new Date(year, index + 1))}
          className={arrowClass}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      {loading ? (
        <SkeletonTable rows={5} columns={7} />
      ) : (
        <div className="overflow-x-auto" tabIndex={0} aria-label="Days of the month">
          <div className="grid min-w-[640px] grid-cols-7 gap-1">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => (
              <div key={name} className="px-2 pb-1 text-slate-500">
                {name}
              </div>
            ))}
            {Array.from({ length: firstWeekday }, (_, blank) => (
              <div key={`blank-${blank}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, offset) => {
              const key = localDateOnly(new Date(year, index, offset + 1))
              const due = tasks.filter((task) => String(task.dueDate).slice(0, 10) === key)
              return (
                <div
                  key={key}
                  className={`min-h-24 rounded-xl bg-tint p-1.5 ${key === today ? 'outline-2 outline-deep' : ''}`}
                >
                  <div className={`px-1 ${key === today ? 'font-bold' : 'text-slate-600'}`}>{offset + 1}</div>
                  <div className="mt-1 grid gap-1">
                    {due.slice(0, 3).map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onOpen(task)}
                        className={`min-w-0 rounded-lg px-2 py-1 text-left text-sm leading-tight ${
                          task.completed
                            ? 'text-slate-500 line-through'
                            : late.has(task.id)
                              ? 'bg-late text-white'
                              : 'bg-deep text-white'
                        }`}
                      >
                        <span className="block truncate font-semibold">{task.vehicle}</span>
                        <span className="block truncate">{task.type}</span>
                      </button>
                    ))}
                    {due.length > 3 && <div className="px-1 text-sm text-slate-600">{due.length - 3} more</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
