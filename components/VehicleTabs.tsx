import Link from 'next/link'
import { useRouter } from 'next/router'

const TABS = [
  { href: '/vehicles', label: 'Vehicles' },
  { href: '/maintenance', label: 'Maintenance' },
]

/** Vehicles and the work they need sit together, under one item in the menu. */
export function VehicleTabs() {
  const { pathname } = useRouter()
  return (
    <nav aria-label="Vehicles and maintenance" className="mb-5 flex gap-1.5">
      {TABS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center rounded-full px-4 font-medium ${pathname === href ? 'bg-tint text-deep' : 'text-slate-600 hover:bg-tint'}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
