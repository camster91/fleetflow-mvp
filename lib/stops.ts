import type { Delivery } from './fleet'

/** What a delivery needs, in the words people see. `open` still needs a driver. */
export type StopKind = 'problem' | 'late' | 'open' | 'road' | 'planned' | 'done' | 'cancelled'

export const STOP_WORDS: Record<StopKind, string> = {
  problem: 'Problem',
  late: 'Late',
  open: 'Needs a driver',
  road: 'On the way',
  planned: 'Planned',
  done: 'Delivered',
  cancelled: 'Cancelled',
}

/** A stop is late once it is this far past its time. */
const LATE_AFTER_MS = 10 * 60 * 1000

/** Records can hold statuses the form does not offer (picked up, failed, delayed). */
const statusOf = (stop: Pick<Delivery, 'status'>): string => stop.status

export function isPastDue(stop: Pick<Delivery, 'scheduledTime'>, now = Date.now()): boolean {
  const due = stop.scheduledTime ? new Date(stop.scheduledTime).getTime() : NaN
  return !Number.isNaN(due) && now - due > LATE_AFTER_MS
}

export function stopKind(
  stop: Pick<Delivery, 'status' | 'assignedDriverId' | 'driver' | 'scheduledTime'>,
  now = Date.now()
): StopKind {
  const status = statusOf(stop)
  if (status === 'delivered') return 'done'
  if (status === 'cancelled') return 'cancelled'
  if (status === 'failed') return 'problem'
  if (!stop.assignedDriverId && !stop.driver) return 'open'
  if (status === 'delayed' || isPastDue(stop, now)) return 'late'
  if (status === 'picked-up' || status === 'in-transit') return 'road'
  return 'planned'
}

/** "10:30 AM", or null when the stop has no time. */
export function stopTime(value: unknown): string | null {
  if (!value) return null
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** Planned for tomorrow or later, on this person's own calendar. */
export function isAfterToday(stop: Pick<Delivery, 'scheduledTime'>, now = new Date()): boolean {
  if (!stop.scheduledTime) return false
  return (
    new Date(stop.scheduledTime).getTime() >= new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
  )
}

export interface StopGroups<T> {
  needsYou: T[]
  onTheWay: T[]
  upNext: T[]
  later: T[]
}

const NEEDS_YOU: StopKind[] = ['problem', 'late', 'open']

/** Sort the stops still to do into the order someone would deal with them. */
export function groupStops<T extends Delivery>(stops: T[], now = new Date()): StopGroups<T> {
  const groups: StopGroups<T> = { needsYou: [], onTheWay: [], upNext: [], later: [] }
  for (const stop of stops) {
    const kind = stopKind(stop, now.getTime())
    if (NEEDS_YOU.includes(kind)) groups.needsYou.push(stop)
    else if (kind === 'road') groups.onTheWay.push(stop)
    else if (kind === 'planned') groups[isAfterToday(stop, now) ? 'later' : 'upNext'].push(stop)
  }
  // Problems first, then late stops, then the ones waiting for a driver. Each stays in time order.
  groups.needsYou.sort(
    (a, b) => NEEDS_YOU.indexOf(stopKind(a, now.getTime())) - NEEDS_YOU.indexOf(stopKind(b, now.getTime()))
  )
  return groups
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']
const say = (count: number, one: string, many: string) => `${NUMBER_WORDS[count] ?? count} ${count === 1 ? one : many}`

/** The day in a sentence or two. `done` is how many were delivered today; null when it can't be loaded. */
export function dayInWords(stops: Delivery[], done: number | null = null, now = new Date()): string {
  const count = (kind: StopKind) => stops.filter((stop) => stopKind(stop, now.getTime()) === kind).length
  const parts: string[] = []
  const problems = count('problem')
  const open = count('open')
  const late = count('late')
  if (problems) parts.push(say(problems, 'stop has a problem.', 'stops have a problem.'))
  if (open) parts.push(say(open, 'stop needs a driver.', 'stops need a driver.'))
  if (late)
    parts.push(
      say(
        late,
        parts.length ? 'is running late.' : 'stop is running late.',
        parts.length ? 'are running late.' : 'stops are running late.'
      )
    )
  if (parts.length) return parts.join(' ')
  const { onTheWay, upNext } = groupStops(stops, now)
  const left = onTheWay.length + upNext.length
  if (left) return `All good. ${say(left, 'stop', 'stops')} to go.`
  if (done) return 'Everything is delivered.'
  return 'Nothing planned for today.'
}
