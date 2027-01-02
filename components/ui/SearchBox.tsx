import { Search } from 'lucide-react'

export function SearchBox({
  label,
  value,
  onChange,
}: {
  /** What is searched, e.g. "Search deliveries". */
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="flex min-h-[50px] w-full max-w-md items-center gap-2.5 rounded-full bg-tint px-[18px] text-slate-600 has-focus-visible:outline-3 has-focus-visible:outline-[#4d8f2a]">
      <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span aria-hidden="true">Search</span>
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-[50px] w-full min-w-0 bg-transparent text-lg text-slate-900 outline-none"
      />
    </label>
  )
}

/** A row of filters; the chosen one is filled in. */
export function FilterTabs({
  options,
  value,
  onChange,
}: {
  options: readonly { value: string; label: string; count?: number }[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 font-medium text-slate-600 hover:bg-tint aria-pressed:bg-deep aria-pressed:text-white"
        >
          {option.label}
          {option.count !== undefined && option.count > 0 && (
            <span className="tabular-nums opacity-75">{option.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}
