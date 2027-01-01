import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

interface ListRowProps {
  title: string
  detail?: string
  /** Who or what it belongs to. Hidden on a phone, where `detail` has to carry it. */
  middle?: ReactNode
  /** Something the reader should notice, e.g. "Needs a service". */
  end?: ReactNode
  onOpen: () => void
}

/** One line in a list: press it to open the thing. */
export function ListRow({ title, detail, middle, end, onOpen }: ListRowProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="-mx-3.5 flex min-h-[72px] w-[calc(100%+1.75rem)] items-center gap-4 rounded-2xl px-3.5 py-3 text-left hover:bg-tint"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[1.15rem] font-semibold leading-snug">{title}</span>
        {detail && <span className="block truncate text-base leading-snug text-slate-500">{detail}</span>}
      </span>
      {middle && <span className="hidden w-44 truncate text-slate-600 sm:block">{middle}</span>}
      {end && <span className="shrink-0 text-right">{end}</span>}
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
    </button>
  )
}
