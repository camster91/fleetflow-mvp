import type { Delivery } from '@/services/apiService'
import { STOP_WORDS, isPastDue, stopKind, stopTime } from '@/lib/stops'

/** "10:30" with a small AM or PM, so a column of times is easy to scan. */
function Clock({ value, late, quiet }: { value?: string; late: boolean; quiet: boolean }) {
  const [clock, half] = (stopTime(value) ?? '').split(/\s/)
  return (
    <span
      className={`text-[1.3rem] leading-tight tracking-[-0.03em] tabular-nums ${quiet ? 'text-slate-500' : 'font-semibold'} ${late ? 'text-late group-aria-pressed:text-white' : ''}`}
    >
      {clock || <span className="text-base font-normal tracking-normal text-slate-500">Any time</span>}
      {half && <span className="ml-0.5 text-sm font-normal tracking-normal">{half}</span>}
    </span>
  )
}

interface StopRowProps {
  stop: Delivery
  selected?: boolean
  onOpen: (stop: Delivery) => void
  /** Show the status in words, for lists that are not already grouped by it. */
  showState?: boolean
  /** Offer "Pick a driver" on stops without one. */
  canAssign?: boolean
}

/** One delivery on one line. Everything else about it opens in the panel. */
export function StopRow({ stop, selected = false, onOpen, showState = false, canAssign = false }: StopRowProps) {
  const kind = stopKind(stop)
  const quiet = kind === 'done' || kind === 'cancelled'
  const late = kind === 'late' || kind === 'problem' || (kind === 'open' && isPastDue(stop))
  const stateTone = late
    ? 'text-late font-semibold'
    : kind === 'open'
      ? 'text-deep font-semibold'
      : kind === 'road'
        ? 'text-[#2d6b1c] font-semibold'
        : 'text-slate-500'
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onOpen(stop)}
      className="group -mx-3.5 grid w-[calc(100%+1.75rem)] grid-cols-[5.1rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3.5 py-3 text-left hover:bg-tint aria-pressed:bg-deep aria-pressed:text-white"
    >
      <Clock value={stop.scheduledTime} late={late} quiet={quiet} />
      <span className="min-w-0">
        <span className={`block truncate text-[1.15rem] leading-snug ${quiet ? 'text-slate-500' : 'font-semibold'}`}>
          {stop.customer}
        </span>
        <span className="block truncate text-base leading-snug text-slate-500 group-aria-pressed:text-blue-200">
          {stop.address}
        </span>
      </span>
      {showState ? (
        <span className="text-right text-base leading-snug sm:grid sm:grid-cols-[7rem_7.5rem] sm:gap-3 sm:text-left">
          <span className="hidden truncate text-slate-600 group-aria-pressed:text-blue-200 sm:block">
            {stop.driver}
          </span>
          <span className={`${stateTone} group-aria-pressed:text-blue-200`}>{STOP_WORDS[kind]}</span>
        </span>
      ) : kind === 'open' && canAssign ? (
        <span className="inline-flex min-h-10 items-center rounded-full bg-go px-4 font-semibold text-deep">
          Pick a driver
        </span>
      ) : (
        <span className="text-right text-base leading-snug text-slate-600 group-aria-pressed:text-blue-200">
          <span className="block max-w-28 truncate">{stop.driver || 'No driver'}</span>
          {late && (
            <span className="block font-semibold text-late group-aria-pressed:text-white">{STOP_WORDS[kind]}</span>
          )}
        </span>
      )}
    </button>
  )
}
