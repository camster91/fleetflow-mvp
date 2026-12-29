import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useSession, signOut } from '@/lib/session'
import {
  LayoutDashboard,
  Car,
  Package,
  Wrench,
  Users,
  Settings,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  LogOut,
  MoreHorizontal,
  Building,
  ShieldCheck,
  Bot,
  CreditCard,
  KeyRound,
  MapPin,
  Store,
} from 'lucide-react'
import { WorkspaceSwitcher } from '@/components/WorkspaceSwitcher'
import { BillingBanner } from '@/components/BillingBanner'
import { useWorkspaceRole } from '@/hooks/useWorkspaceRole'
import { resolveDashboardRole } from '@/lib/dashboardRoles'

interface NavItem {
  id: string
  label: string
  icon: React.ElementType
  href?: string
}

const navItems: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
  { id: 'vehicles', label: 'Vehicles', icon: Car, href: '/vehicles' },
  { id: 'deliveries', label: 'Deliveries', icon: Package, href: '/deliveries' },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench, href: '/maintenance' },
  { id: 'team', label: 'Team', icon: Users, href: '/team' },
  { id: 'clients', label: 'Clients', icon: Building, href: '/clients' },
]

interface BottomTabBarProps {
  role: string | undefined
  currentPath: string
  onOpenSidebar: () => void
}

const BottomTabBar: React.FC<BottomTabBarProps> = ({ role, currentPath, onOpenSidebar }) => {
  // Tabs follow the role in the active workspace. Admins and dispatchers share the full set.
  const ROLE_TABS = {
    driver: [
      { href: '/dashboard', icon: LayoutDashboard, label: 'Home' },
      { href: '/deliveries', icon: Package, label: 'Deliveries' },
      { href: '/vehicles', icon: Car, label: 'Vehicle' },
      { href: '/maintenance', icon: Wrench, label: 'Inspect' },
      { href: '#more', icon: MoreHorizontal, label: 'More' },
    ],
    default: [
      { href: '/dashboard', icon: LayoutDashboard, label: 'Home' },
      { href: '/vehicles', icon: Car, label: 'Vehicles' },
      { href: '/deliveries', icon: Package, label: 'Deliveries' },
      { href: '/maintenance', icon: Wrench, label: 'Maintenance' },
      { href: '#more', icon: MoreHorizontal, label: 'More' },
    ],
  }

  const tabs = ROLE_TABS[role as keyof typeof ROLE_TABS] || ROLE_TABS.default

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 shadow-lg">
      <div className="flex items-stretch" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {tabs.map((tab) => {
          const Icon = tab.icon
          const isTabActive =
            currentPath === tab.href ||
            (tab.href !== '/dashboard' && tab.href !== '#more' && currentPath.startsWith(tab.href))

          if (tab.href === '#more') {
            return (
              <button
                key="more"
                onClick={onOpenSidebar}
                className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] transition-colors active:bg-slate-50 select-none"
                style={{ touchAction: 'manipulation' }}
                aria-label="Open menu"
              >
                <Icon className="h-5 w-5 text-slate-400" />
                <span className="text-[10px] font-medium text-slate-500">{tab.label}</span>
              </button>
            )
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isTabActive ? 'page' : undefined}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] transition-colors active:bg-slate-50 select-none"
              style={{ touchAction: 'manipulation' }}
            >
              {isTabActive ? (
                <span className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl bg-blue-50">
                  <Icon className="h-5 w-5 text-blue-600" />
                  <span className="text-[10px] font-medium text-blue-600">{tab.label}</span>
                </span>
              ) : (
                <>
                  <Icon className="h-5 w-5 text-slate-400" />
                  <span className="text-[10px] font-medium text-slate-500">{tab.label}</span>
                </>
              )}
            </Link>
          )
        })}
      </div>
    </div>
  )
}

interface DashboardLayoutProps {
  children: React.ReactNode
  title?: string
  subtitle?: string
  actions?: React.ReactNode
  breadcrumbs?: { label: string; href?: string }[]
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  title,
  subtitle,
  actions,
  breadcrumbs,
}) => {
  const { data: session } = useSession()
  const { role: workspaceRole } = useWorkspaceRole()
  const router = useRouter()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  // Lock body scroll when mobile sidebar is open
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = sidebarOpen ? 'hidden' : ''
    }
    return () => {
      if (typeof document !== 'undefined') document.body.style.overflow = ''
    }
  }, [sidebarOpen])

  useEffect(() => {
    const h = () => setSidebarOpen(false)
    router.events.on('routeChangeComplete', h)
    return () => router.events.off('routeChangeComplete', h)
  }, [router])

  useEffect(() => {
    const h = () => setUserMenuOpen(false)
    if (userMenuOpen) {
      document.addEventListener('click', h)
      return () => document.removeEventListener('click', h)
    }
  }, [userMenuOpen])

  const isActive = (item: NavItem) => {
    if (item.href) return router.asPath === item.href || router.asPath.startsWith(item.href)
    return false
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 dark:text-white">
      {/* Sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-50 flex h-full w-72 flex-col bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-700">
          <Link href="/dashboard">
            <Image
              src="/brand/logo/logo-horizontal.svg"
              alt="Stopline"
              width={140}
              height={28}
              className="h-7 w-auto"
              priority
            />
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
            className="lg:hidden p-2 text-slate-400 hover:text-slate-600 rounded-lg"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3">
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = isActive(item)
              return (
                <div key={item.id}>
                  <Link
                    href={item.href || '#'}
                    className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${active ? 'bg-blue-50 text-blue-900' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                  >
                    <Icon className={`h-5 w-5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </Link>
                </div>
              )
            })}
          </div>
        </nav>

        {/* User profile */}
        <div className="border-t border-slate-200 dark:border-slate-700 p-4">
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation()
                setUserMenuOpen(!userMenuOpen)
              }}
              className="w-full flex items-center space-x-3 p-2 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <div className="h-10 w-10 shrink-0 rounded-full bg-blue-900 flex items-center justify-center">
                <span className="text-white font-medium">{session?.user?.name?.charAt(0) || 'U'}</span>
              </div>
              {/* min-w-0 lets long names and emails truncate inside the sidebar instead of spilling over the page. */}
              <div className="min-w-0 flex-1 text-left">
                <p className="text-sm font-medium text-slate-900 truncate">{session?.user?.name || 'User'}</p>
                {session?.user?.email ? <p className="text-xs text-slate-500 truncate">{session.user.email}</p> : null}
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
            {userMenuOpen && (
              <div className="absolute bottom-full left-0 right-0 mb-2 bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 py-1">
                <Link
                  href="/settings/profile"
                  className="flex items-center space-x-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                >
                  <Settings className="h-4 w-4" />
                  <span>Settings</span>
                </Link>
                <Link
                  href="/settings/security"
                  className="flex items-center space-x-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Security</span>
                </Link>
                <Link
                  href="/settings/ai"
                  className="flex items-center space-x-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                >
                  <Bot className="h-4 w-4" />
                  <span>Connect AI</span>
                </Link>
                {workspaceRole === 'OWNER' && (
                  <Link
                    href="/settings/billing"
                    className="flex items-center space-x-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>Billing</span>
                  </Link>
                )}
                {session?.user?.role === 'admin' && (
                  <Link
                    href="/settings/stripe"
                    className="flex items-center space-x-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>Stripe</span>
                  </Link>
                )}
                {session?.user?.role === 'admin' && (
                  <Link
                    href="/settings/maps"
                    className="flex items-center space-x-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                  >
                    <MapPin className="h-4 w-4" />
                    <span>Google Maps</span>
                  </Link>
                )}
                {session?.user?.role === 'admin' && (
                  <Link
                    href="/settings/app-directories"
                    className="flex items-center space-x-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                  >
                    <Store className="h-4 w-4" />
                    <span>App directories</span>
                  </Link>
                )}
                <button
                  onClick={() => signOut({ callbackUrl: '/auth/login' })}
                  className="w-full flex items-center space-x-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile bottom tab bar */}
      <BottomTabBar
        role={workspaceRole ? resolveDashboardRole(workspaceRole) : undefined}
        currentPath={router.asPath}
        onOpenSidebar={() => setSidebarOpen(true)}
      />

      {/* Main content */}
      <div className="lg:ml-72 min-h-screen flex flex-col">
        {/* Top header */}
        <header className="sticky top-0 z-30 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <div className="h-16 flex items-center justify-between px-4 sm:px-6 lg:px-8">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 text-slate-600 bg-slate-100 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              {breadcrumbs && (
                <nav className="hidden sm:flex items-center space-x-2 text-sm">
                  {breadcrumbs.map((crumb, i) => (
                    <React.Fragment key={i}>
                      {i > 0 && <ChevronRight className="h-4 w-4 text-slate-400" />}
                      {crumb.href ? (
                        <Link href={crumb.href} className="text-slate-500 hover:text-slate-700">
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="text-slate-900 font-medium">{crumb.label}</span>
                      )}
                    </React.Fragment>
                  ))}
                </nav>
              )}
            </div>
            <div className="flex items-center space-x-2 sm:space-x-4">
              <WorkspaceSwitcher />
              {actions && <div className="hidden sm:flex items-center space-x-2">{actions}</div>}
            </div>
          </div>
        </header>

        {/* Page header */}
        {(title || subtitle) && (
          <div className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                {title && <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>}
                {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
              </div>
              {actions && <div className="flex sm:hidden items-center space-x-2">{actions}</div>}
            </div>
          </div>
        )}

        {/* Page content — pb-20 on mobile so content clears the bottom tab bar */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-20 lg:pb-6">
          <div className="animate-fade-in">
            <BillingBanner role={workspaceRole} />
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

export default DashboardLayout
