import Link from 'next/link'
import { useRouter } from 'next/router'
import { LogOut } from 'lucide-react'
import { signOut, useSession } from '@/lib/session'
import type { TeamRole } from '@/types'

/** Every settings page in one row, so none of them is hidden in a menu. */
export function SettingsNav({ role }: { role: TeamRole | null }) {
  const { data: session } = useSession()
  const { asPath } = useRouter()
  const platformAdmin = session?.user?.role === 'admin'
  const links = [
    { href: '/settings/profile', label: 'Profile' },
    { href: '/settings/security', label: 'Security' },
    { href: '/settings/ai', label: 'Claude and ChatGPT' },
    ...(role === 'OWNER' ? [{ href: '/settings/billing', label: 'Billing' }] : []),
    ...(platformAdmin
      ? [
          { href: '/settings/stripe', label: 'Stripe' },
          { href: '/settings/maps', label: 'Google Maps' },
          { href: '/settings/app-directories', label: 'App directories' },
        ]
      : []),
  ]
  return (
    <nav aria-label="Settings" className="mb-8 flex flex-wrap items-center gap-1.5">
      {links.map(({ href, label }) => {
        const active = asPath.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-4 font-medium ${active ? 'bg-deep text-white' : 'text-slate-600 hover:bg-tint'}`}
          >
            {label}
          </Link>
        )
      })}
      <button
        type="button"
        onClick={() => signOut({ callbackUrl: '/auth/login' })}
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium text-late hover:bg-red-50 lg:hidden"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign out
      </button>
    </nav>
  )
}
