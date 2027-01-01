import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from '@/lib/session'
import { DashboardLayout } from '@/components/layouts/DashboardLayout'
import DriverDashboard from '@/components/role-dashboards/DriverDashboard'
import MaintenanceDashboard from '@/components/role-dashboards/MaintenanceDashboard'
import TodayBoard from '@/components/role-dashboards/TodayBoard'
import { resolveDashboardRole, type DashboardRole } from '@/lib/dashboardRoles'
import { dashboardContractSchema, type DashboardToday } from '@/lib/dashboardContract'
import type { CommandCentreData } from '@/components/role-dashboards/CommandCentre'

const REFRESH_MS = 30_000
const EMPTY: CommandCentreData = { vehicles: [], deliveries: [], maintenance: [] }

export default function Dashboard() {
  const { status } = useSession()
  const [role, setRole] = useState<DashboardRole | null>(null)
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [partial, setPartial] = useState(false)
  const [availability, setAvailability] = useState({ vehicles: false, deliveries: false, maintenance: false })
  const [restricted, setRestricted] = useState({ vehicles: false, deliveries: false, maintenance: false })
  const [totals, setTotals] = useState<Record<'vehicles' | 'deliveries' | 'maintenance', number | null>>({
    vehicles: null,
    deliveries: null,
    maintenance: null,
  })
  const [today, setToday] = useState<DashboardToday | null>(null)
  const [error, setError] = useState(false)
  const requestGeneration = useRef(0)
  const activeRequest = useRef<AbortController | null>(null)
  const cancelActiveRequest = useCallback(() => {
    requestGeneration.current++
    activeRequest.current?.abort()
  }, [])
  // A refresh in the background keeps the page as it was when the connection drops for a moment.
  const load = useCallback(async ({ background = false } = {}) => {
    const generation = ++requestGeneration.current
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    if (!background) {
      setLoading(true)
      setError(false)
    }
    try {
      const response = await fetch('/api/dashboard/context', { signal: controller.signal })
      if (!response.ok) {
        if (background && ![401, 403].includes(response.status)) return
        throw new Error('denied')
      }
      const body = dashboardContractSchema.parse(await response.json())
      if (controller.signal.aborted || generation !== requestGeneration.current) return
      const rawRole = typeof body?.role === 'string' ? body.role.trim().toUpperCase() : ''
      if (
        ![
          'OWNER',
          'ADMIN',
          'MANAGER',
          'DISPATCHER',
          'DISPATCH',
          'TECHNICIAN',
          'MAINTENANCE',
          'DRIVER',
          'VIEWER',
          'MEMBER',
        ].includes(rawRole)
      )
        throw new Error('invalid')
      const sources = body.sources
      setRole(resolveDashboardRole(rawRole))
      setToday(body.today ?? null)
      setData({
        vehicles: sources.vehicles.items as unknown as CommandCentreData['vehicles'],
        deliveries: sources.deliveries.items as unknown as CommandCentreData['deliveries'],
        maintenance: sources.maintenance.items as unknown as CommandCentreData['maintenance'],
      })
      setTotals({
        vehicles: sources.vehicles?.total ?? null,
        deliveries: sources.deliveries?.total ?? null,
        maintenance: sources.maintenance?.total ?? null,
      })
      const nextAvailability = {
        vehicles: sources.vehicles?.available === true,
        deliveries: sources.deliveries?.available === true,
        maintenance: sources.maintenance?.available === true,
      }
      // A source the role may not view is not a partial outage.
      const nextRestricted = {
        vehicles: sources.vehicles?.error === 'FORBIDDEN',
        deliveries: sources.deliveries?.error === 'FORBIDDEN',
        maintenance: sources.maintenance?.error === 'FORBIDDEN',
      }
      setAvailability(nextAvailability)
      setRestricted(nextRestricted)
      setPartial(
        (Object.keys(nextAvailability) as Array<keyof typeof nextAvailability>).some(
          (key) => !nextAvailability[key] && !nextRestricted[key]
        )
      )
      setLoading(false)
    } catch (error) {
      if (controller.signal.aborted || generation !== requestGeneration.current) return
      // Only a clear "no" replaces the page. A lost connection or a wifi sign-in page does not.
      if (background && !(error instanceof Error && error.message === 'denied')) return
      setRole(null)
      setError(true)
      setLoading(false)
    }
  }, [])
  const retry = useCallback(() => void load(), [load])
  const refresh = useCallback(() => load({ background: true }), [load])
  useEffect(() => {
    if (status === 'authenticated') void load()
    return cancelActiveRequest
  }, [cancelActiveRequest, load, status])
  // Keep the day current while it is on screen, and catch up when someone comes back to it.
  useEffect(() => {
    if (!role) return
    const poll = () => {
      if (!document.hidden) void refresh()
    }
    const timer = setInterval(poll, REFRESH_MS)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [role, refresh])
  if ((loading && !role) || status === 'loading')
    return (
      <DashboardLayout>
        <div role="status" aria-live="polite" className="p-6">
          Loading your day…
        </div>
      </DashboardLayout>
    )
  if (status !== 'authenticated' || error || !role)
    return (
      <DashboardLayout>
        <div role="alert" className="max-w-lg rounded-2xl bg-red-50 p-6">
          <h1 className="text-xl font-bold">Your day can’t be opened</h1>
          <p className="mt-1">We couldn’t check your access to this business. Try again, or sign out and back in.</p>
          {status === 'authenticated' && (
            <button onClick={() => void load()} className="mt-4 min-h-11 font-semibold underline underline-offset-4">
              Try again
            </button>
          )}
        </div>
      </DashboardLayout>
    )
  const props = {
    ...data,
    partial,
    retry,
    refresh,
    availability,
    restricted,
    totals,
    today,
  }
  return (
    <DashboardLayout>
      {role === 'maintenance' ? (
        <MaintenanceDashboard {...props} />
      ) : role === 'driver' ? (
        <DriverDashboard {...props} />
      ) : (
        <TodayBoard {...props} canManage={role !== 'viewer'} canInvite={role === 'admin'} />
      )}
    </DashboardLayout>
  )
}
