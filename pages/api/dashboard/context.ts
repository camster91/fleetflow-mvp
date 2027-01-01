import type { NextApiRequest, NextApiResponse } from 'next'
import { requireTenantContext } from '@/lib/apiAuth'
import { prisma } from '@/lib/prisma'
import { dbToDelivery, dbToMaintenanceTask, dbToVehicle } from '@/lib/fleet'
import { resolveDashboardRole } from '@/lib/dashboardRoles'
import { TODAY_STOPS_LIMIT } from '@/lib/dashboardContract'
import { canViewDeliveries, canViewMaintenance, canViewVehicles } from '@/lib/permissions'
import {
  DRIVER_DELIVERY_SELECT,
  DRIVER_MAINTENANCE_SELECT,
  DRIVER_VEHICLE_SELECT,
  driverDeliveryDto,
  driverMaintenanceDto,
  driverVehicleDto,
} from '@/lib/driverScope'
import { OPEN_DELIVERY_STATUSES } from '@/lib/deliveryTransitions'
import { normalizeTimeZone, startOfTodayInZone, startOfTodayInstant } from '@/lib/dateOnly'

const ON_THE_ROAD = ['picked-up', 'in-transit']
const PROBLEM_STATUSES = ['failed', 'delayed']

/** The workspace's zone for "today": the team's when in a team, else the user's own. */
async function workspaceTimeZone(teamId: string | null, userId: string): Promise<string> {
  try {
    const row = teamId
      ? await prisma.team.findUnique({ where: { id: teamId }, select: { timeZone: true } })
      : await prisma.user.findUnique({ where: { id: userId }, select: { timeZone: true } })
    return normalizeTimeZone(row?.timeZone)
  } catch {
    return normalizeTimeZone(null)
  }
}

/** Today's numbers. Any count that fails is null, so the page can say so instead of showing 0. */
async function todayCounts(
  deliveryWhere: object,
  maintenanceWhere: object,
  canSeeDeliveries: boolean,
  canSeeMaintenance: boolean,
  timeZone: string
) {
  const count = async (allowed: boolean, run: () => Promise<number>) => {
    if (!allowed) return null
    try {
      return await run()
    } catch {
      return null
    }
  }
  const and = (where: object, extra: object) => ({ AND: [where, extra] })
  const [unassigned, onTheRoad, problems, deliveredToday, openStops, maintenanceOverdue] = await Promise.all([
    count(canSeeDeliveries, () =>
      prisma.delivery.count({ where: and(deliveryWhere, { status: 'pending', assignedDriverId: null }) })
    ),
    count(canSeeDeliveries, () =>
      prisma.delivery.count({ where: and(deliveryWhere, { status: { in: ON_THE_ROAD } }) })
    ),
    count(canSeeDeliveries, () =>
      prisma.delivery.count({ where: and(deliveryWhere, { status: { in: PROBLEM_STATUSES } }) })
    ),
    count(canSeeDeliveries, () =>
      prisma.delivery.count({
        where: and(deliveryWhere, { status: 'delivered', completedTime: { gte: startOfTodayInstant(timeZone) } }),
      })
    ),
    count(canSeeDeliveries, () =>
      prisma.delivery.count({ where: and(deliveryWhere, { status: { in: OPEN_DELIVERY_STATUSES } }) })
    ),
    count(canSeeMaintenance, () =>
      prisma.maintenanceTask.count({
        where: and(maintenanceWhere, { completed: false, dueDate: { lt: startOfTodayInZone(timeZone) } }),
      })
    ),
  ])
  return { unassigned, onTheRoad, problems, deliveredToday, openStops, maintenanceOverdue }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Done and planned stops per driver for today. Left out when it can't be loaded; the page works without it. */
async function driverProgress(deliveryWhere: object, timeZone: string) {
  const start = startOfTodayInstant(timeZone)
  try {
    const rows = await prisma.delivery.findMany({
      where: {
        AND: [
          deliveryWhere,
          { assignedDriverId: { not: null } },
          {
            OR: [
              { status: 'delivered', completedTime: { gte: start } },
              {
                status: { in: [...OPEN_DELIVERY_STATUSES, 'failed'] },
                OR: [{ scheduledTime: null }, { scheduledTime: { lt: new Date(start.getTime() + DAY_MS) } }],
              },
            ],
          },
        ],
      },
      select: { assignedDriverId: true, driver: true, status: true },
      take: 1000,
    })
    const byDriver = new Map<string, { name: string; done: number; total: number }>()
    for (const row of rows) {
      const entry = byDriver.get(row.assignedDriverId as string) ?? { name: row.driver || 'Driver', done: 0, total: 0 }
      entry.total++
      if (row.status === 'delivered') entry.done++
      byDriver.set(row.assignedDriverId as string, entry)
    }
    return [...byDriver.values()].sort((a, b) => a.name.localeCompare(b.name))
  } catch {
    return undefined
  }
}

const TAKE = 10
/** What the Today page lists for the office: stops still to do, and ones that went wrong. */
const TODAY_STATUSES = [...OPEN_DELIVERY_STATUSES, 'failed']
const content = {
  admin: {
    decisions: [
      'Which fleet risks need intervention?',
      'Where is capacity constrained?',
      'Which team changes unblock work?',
    ],
    // Planning today's stops comes first; drivers and vehicles are what a new owner sets up for it.
    actions: [
      ['Plan deliveries', '/deliveries'],
      ['Add a driver', '/team'],
      ['Add a vehicle', '/vehicles'],
    ],
  },
  dispatcher: {
    decisions: [
      'Which exceptions threaten today?',
      'Which deliveries are unassigned?',
      'Which routes need rebalancing?',
    ],
    actions: [
      ['Assign delivery', '/deliveries'],
      ['Review active deliveries', '/deliveries'],
      ['Check driver status', '/vehicles'],
    ],
  },
  maintenance: {
    decisions: ['Which work is overdue?', 'Which vehicle is highest priority?'],
    actions: [
      ['Update work orders', '/maintenance'],
      ['Review maintenance schedule', '/maintenance'],
    ],
  },
  driver: {
    decisions: ['What is my next assigned stop?', 'Does my vehicle need attention?'],
    actions: [
      ['Open my deliveries', '/deliveries'],
      ['View my assigned vehicle', '/vehicles'],
    ],
  },
  viewer: {
    decisions: ['What needs attention?', 'How much work is open?', 'Is dashboard coverage complete?'],
    actions: [],
  },
} as const

// A source the role may not list (same helpers as the list routes) is never
// queried; it is reported as FORBIDDEN so the UI can tell it apart from an outage.
const forbiddenSource = () => ({
  available: false,
  error: 'FORBIDDEN',
  items: [] as unknown[],
  total: null,
  truncated: false,
})

async function source<T>(allowed: boolean, rows: () => Promise<T[]>, total: () => Promise<number>) {
  if (!allowed) return forbiddenSource()
  try {
    const [items, count] = await Promise.all([rows(), total()])
    return { available: true, error: null, items, total: count, truncated: count > items.length }
  } catch {
    return { available: false, error: 'SOURCE_UNAVAILABLE', items: [] as T[], total: null, truncated: false }
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const context = await requireTenantContext(req, res)
  if (!context) return
  const dashboardRole = resolveDashboardRole(context.tenant.role)
  const driverScope = dashboardRole === 'driver' ? { assignedDriverId: context.session.user.id } : {}
  const vehicleWhere = { ...context.tenant.resourceWhere, ...driverScope }
  const deliveryWhere = { ...context.tenant.resourceWhere, ...driverScope }
  const maintenanceWhere =
    dashboardRole === 'driver'
      ? { ...context.tenant.resourceWhere, vehicle: { assignedDriverId: context.session.user.id } }
      : context.tenant.resourceWhere
  // Finished jobs stay out, or ten old ones would fill the list and hide what is late now.
  const openMaintenance = { AND: [maintenanceWhere, { completed: false }] }
  const driverDashboard = dashboardRole === 'driver'
  const role = context.tenant.role
  const [vehicles, deliveries, maintenance] = await Promise.all([
    source<unknown>(
      canViewVehicles(role),
      () =>
        driverDashboard
          ? prisma.vehicle
              .findMany({
                where: vehicleWhere,
                orderBy: { createdAt: 'asc' },
                select: DRIVER_VEHICLE_SELECT,
                take: TAKE,
              })
              .then((rows) => rows.map(driverVehicleDto))
          : prisma.vehicle
              .findMany({ where: vehicleWhere, orderBy: { createdAt: 'asc' }, take: TAKE })
              .then((rows) => rows.map(dbToVehicle)),
      () => prisma.vehicle.count({ where: vehicleWhere })
    ),
    source<unknown>(
      canViewDeliveries(role),
      () =>
        driverDashboard
          ? prisma.delivery
              .findMany({
                // A driver's list is the stops still to do: the planned route first, then by when they are due.
                where: { ...deliveryWhere, status: { in: OPEN_DELIVERY_STATUSES } },
                orderBy: [
                  { stopOrder: { sort: 'asc', nulls: 'last' } },
                  { scheduledTime: { sort: 'asc', nulls: 'last' } },
                  { createdAt: 'asc' },
                ],
                select: DRIVER_DELIVERY_SELECT,
                take: TAKE,
              })
              .then((rows) => rows.map(driverDeliveryDto))
          : prisma.delivery
              .findMany({
                where: { AND: [deliveryWhere, { status: { in: TODAY_STATUSES } }] },
                orderBy: [{ scheduledTime: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
                take: TODAY_STOPS_LIMIT,
              })
              .then((rows) => rows.map(dbToDelivery)),
      () =>
        prisma.delivery.count({
          where: driverDashboard
            ? { ...deliveryWhere, status: { in: OPEN_DELIVERY_STATUSES } }
            : { AND: [deliveryWhere, { status: { in: TODAY_STATUSES } }] },
        })
    ),
    source<unknown>(
      canViewMaintenance(role),
      () =>
        driverDashboard
          ? prisma.maintenanceTask
              .findMany({
                where: openMaintenance,
                orderBy: { dueDate: 'asc' },
                select: DRIVER_MAINTENANCE_SELECT,
                take: TAKE,
              })
              .then((rows) => rows.map(driverMaintenanceDto))
          : prisma.maintenanceTask
              .findMany({
                where: openMaintenance,
                orderBy: { dueDate: 'asc' },
                include: { vehicle: { select: { name: true } } },
                take: TAKE,
              })
              .then((rows) => rows.map(dbToMaintenanceTask)),
      () => prisma.maintenanceTask.count({ where: openMaintenance })
    ),
  ])
  const sources = { vehicles, deliveries, maintenance }
  const timeZone = await workspaceTimeZone(context.tenant.teamId, context.session.user.id)
  const [counts, drivers] = await Promise.all([
    todayCounts(deliveryWhere, maintenanceWhere, canViewDeliveries(role), canViewMaintenance(role), timeZone),
    canViewDeliveries(role) && !driverDashboard ? driverProgress(deliveryWhere, timeZone) : undefined,
  ])
  const today = { ...counts, ...(drivers ? { drivers } : {}) }
  const permitted = Object.values(sources).filter((item) => item.error !== 'FORBIDDEN')
  if (permitted.length > 0 && permitted.every((item) => !item.available))
    return res.status(503).json({ error: 'Dashboard data unavailable' })
  return res.status(200).json({
    role: context.tenant.role,
    dashboardRole,
    onboardingCompleted: context.session.user.onboardingCompleted === true,
    decisions: [...content[dashboardRole].decisions],
    actions: content[dashboardRole].actions.map(([label, href]) => ({ label, href })),
    sources,
    today,
  })
}
