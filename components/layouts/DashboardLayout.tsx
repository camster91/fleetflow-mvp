import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { AlignLeft, Building, ChevronLeft, LogOut, Package, Settings, Truck, Users, Wrench } from 'lucide-react'
import { useSession, signOut } from '@/lib/session'
import { WorkspaceSwitcher } from '@/components/WorkspaceSwitcher'
import { BillingBanner } from '@/components/BillingBanner'
import { useWorkspaceRole } from '@/hooks/useWorkspaceRole'
import { canViewClients, canViewDeliveries, canViewTeam, canViewVehicles } from '@/lib/permissions'
import type { TeamRole } from '@/types'
import { SettingsNav } from './SettingsNav'

interface NavItem {
  href: string
  label: string
  icon: React.ElementType
  /** Other paths that belong to this page. */
  also?: string
}

const TODAY: NavItem = { href: '/dashboard', label: 'Today', icon: AlignLeft }
const MAINTENANCE: NavItem = { href: '/maintenance', label: 'Maintenance', icon: Wrench }

/** The pages this role can open. Maintenance sits inside Vehicles, except for people who can't see vehicles. */
export function navItemsFor(role: TeamRole | null): NavItem[] {
  if (!role) return [TODAY]
  const items = [TODAY]
  if (canViewDeliveries(role)) items.push({ href: '/deliveries', label: 'Deliveries', icon: Package })
  if (canViewClients(role)) items.push({ href: '/clients', label: 'Clients', icon: Building })
  if (canViewVehicles(role)) items.push({ href: '/vehicles', label: 'Vehicles', icon: Truck, also: '/maintenance' })
  else items.push(MAINTENANCE)
  if (canViewTeam(role)) items.push({ href: '/team', label: 'Team', icon: Users })
  return items
}

interface DashboardLayoutProps {
  children: React.ReactNode
  breadcrumbs?: { label: string; href?: string }[]
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children, breadcrumbs = [] }) => {
  const { data: session } = useSession()
  const { role } = useWorkspaceRole()
  const { asPath } = useRouter()
  const items = navItemsFor(role)
  const isActive = (item: NavItem) => asPath.startsWith(item.href) || (!!item.also && asPath.startsWith(item.also))
  const inSettings = asPath.startsWith('/settings')
  // Only pages inside another page get a way back; the menu covers the rest.
  const parent = breadcrumbs.length > 2 ? breadcrumbs[breadcrumbs.length - 2] : undefined

  return (
    <div className="min-h-screen bg-white text-slate-900 lg:pl-56">
      {/* Menu: a green side panel on a computer, a slim bar on a phone */}
      <aside className="flex items-center gap-3 bg-deep px-4 py-3 text-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-56 lg:flex-col lg:items-stretch lg:gap-1 lg:px-3.5 lg:py-5">
        <Link href="/dashboard" className="mr-auto shrink-0 lg:mb-5 lg:mr-0 lg:px-2">
          <Image
            src="/brand/logo/logo-horizontal-dark.svg"
            alt="Stopline"
            width={170}
            height={34}
            className="h-[34px] w-auto"
            priority
          />
        </Link>
        <nav aria-label="Main" className="hidden flex-col gap-1 lg:flex">
          {items.map((item) => {
            const Icon = item.icon
            const active = isActive(item)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 text-lg ${active ? 'bg-deep-2 font-semibold text-white' : 'font-medium text-blue-200 hover:bg-deep-2'}`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-go' : ''}`} aria-hidden="true" />
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="min-w-0 lg:mt-auto lg:px-1 lg:pb-3">
          <WorkspaceSwitcher />
        </div>
        <Link
          href="/settings/profile"
          aria-label="Settings"
          aria-current={inSettings ? 'page' : undefined}
          className={`flex min-h-11 min-w-11 items-center justify-center gap-3 rounded-xl font-medium text-blue-200 hover:bg-deep-2 lg:justify-start lg:px-3.5 lg:text-lg ${inSettings ? 'bg-deep-2 text-white' : ''}`}
        >
          <Settings className="h-5 w-5" aria-hidden="true" />
          <span className="hidden lg:inline">Settings</span>
        </Link>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: '/auth/login' })}
          className="hidden min-h-11 items-center gap-3 rounded-xl px-3.5 text-lg font-medium text-blue-200 hover:bg-deep-2 lg:flex"
          title={session?.user?.email ? `Signed in as ${session.user.email}` : undefined}
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
          Sign out
        </button>
      </aside>

      {/* Phone tabs */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white px-1.5 pt-1.5 lg:hidden"
        style={{ paddingBottom: 'max(6px, env(safe-area-inset-bottom, 0px))' }}
      >
        {items.map((item) => {
          const Icon = item.icon
          const active = isActive(item)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[54px] flex-1 select-none flex-col items-center justify-center gap-0.5 rounded-xl text-[0.8125rem] ${active ? 'bg-tint font-bold text-deep' : 'font-medium text-slate-500'}`}
              style={{ touchAction: 'manipulation' }}
            >
              <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <main className="px-5 pb-44 pt-6 lg:px-11 lg:pb-16 lg:pt-9 min-[1100px]:has-[[data-pane]]:pr-[430px]">
        {parent?.href && (
          <Link
            href={parent.href}
            className="mb-4 inline-flex min-h-11 items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            {parent.label}
          </Link>
        )}
        <BillingBanner role={role} />
        {inSettings && <SettingsNav role={role} />}
        {children}
      </main>
    </div>
  )
}

export default DashboardLayout
