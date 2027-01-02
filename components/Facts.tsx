import type { ReactNode } from 'react'

/** What is known about one thing, as a label and a value each. Empty ones are left out. */
export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  const known = items.filter(([, value]) => value !== undefined && value !== null && value !== '' && value !== false)
  if (known.length === 0) return null
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {known.map(([label, value]) => (
        <div key={label}>
          <dt className="text-slate-500">{label}</dt>
          <dd className="whitespace-pre-line break-words text-lg font-medium leading-snug text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
