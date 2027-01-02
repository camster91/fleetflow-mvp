import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/** The boxes most people skip, one tap away. */
export function MoreFields({
  label,
  open = false,
  hasError = false,
  children,
}: {
  label: string
  open?: boolean
  /** A box inside needs fixing: open up, and stay open while they fix it. */
  hasError?: boolean
  children: ReactNode
}) {
  const [shown, setShown] = useState(open)
  if (hasError && !shown) setShown(true)
  return (
    <>
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
        className="inline-flex min-h-11 items-center gap-2 font-semibold text-deep underline underline-offset-4"
      >
        {label}
        <ChevronDown className={`h-5 w-5 ${shown ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {shown && <div className="grid gap-5">{children}</div>}
    </>
  )
}
