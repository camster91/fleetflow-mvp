import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { assertSameOrigin, requireTenantContext } from '../../lib/apiAuth'
import { newWorkBlockedReason } from '../../lib/billing'
import { startOfTodayInstant } from '../../lib/dateOnly'
import { OPEN_DELIVERY_STATUSES } from '../../lib/deliveryTransitions'
import { resolveDriverAssignment } from '../../lib/driverAssignment'
import { logActivity } from '../../lib/fleet'
import { GoogleRoutesError, MAX_ROUTE_STOPS, planFastestOrder, RouteNotFoundError } from '../../lib/googleRoutes'
import { loadMapsKey } from '../../lib/mapsSettings'
import { canAssignDrivers, canManageDeliveries } from '../../lib/permissions'
import { prisma } from '../../lib/prisma'
import { runWrites } from '../../lib/runWrites'

/** Each plan is one paid Google request, so a business gets plenty for a day but never a runaway bill. */
export const PLANS_PER_DAY = 50
const DAY_MS = 86_400_000

const planSchema = z
  .object({
    driverId: z.string().min(1).max(64),
    // Blank uses the address saved the last time a route was planned.
    startAddress: z.string().trim().max(500).optional(),
  })
  .strict()

const STOP_SELECT = { id: true, customer: true, address: true, stopOrder: true } as const

/** The driver's open stops for today: due today or earlier, or with no time set. Later days wait their turn. */
function todaysStops(resourceWhere: object, driverId: string, timeZone: string | null | undefined) {
  // A day and a half after local midnight is always inside tomorrow, also when the clocks change.
  const startOfToday = startOfTodayInstant(timeZone ?? '')
  const startOfTomorrow = startOfTodayInstant(timeZone ?? '', new Date(startOfToday.getTime() + 1.5 * DAY_MS))
  return prisma.delivery.findMany({
    where: {
      AND: [
        resourceWhere,
        { assignedDriverId: driverId, status: { in: OPEN_DELIVERY_STATUSES } },
        { OR: [{ scheduledTime: null }, { scheduledTime: { lt: startOfTomorrow } }] },
      ],
    },
    orderBy: [
      { stopOrder: { sort: 'asc', nulls: 'last' } },
      { scheduledTime: { sort: 'asc', nulls: 'last' } },
      { createdAt: 'asc' },
    ],
    select: STOP_SELECT,
    take: 100,
  })
}

/**
 * Best route: puts one driver's stops for today in the fastest order.
 * GET shows whether it is on, the saved start address and (with ?driverId=) the driver's stops in order.
 * POST plans the route. DELETE goes back to the order the stops are due.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!['GET', 'POST', 'DELETE'].includes(req.method || '')) {
    res.setHeader('Allow', 'GET, POST, DELETE')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const context = await requireTenantContext(req, res)
  if (!context) return
  const { session, tenant } = context
  if (!assertSameOrigin(req, res)) return
  if (!canManageDeliveries(tenant.role) || !canAssignDrivers(tenant.role))
    return res.status(403).json({ error: 'Forbidden' })
  const { teamId } = tenant
  // Drivers belong to a team, so a personal workspace has no route to plan.
  if (!teamId) {
    if (req.method === 'GET') return res.json({ ready: false, startAddress: '', stops: [] })
    return res.status(400).json({ error: 'Make your team first, then add a driver.' })
  }

  const driverId = req.method === 'POST' ? req.body?.driverId : req.query.driverId
  if (driverId !== undefined || req.method !== 'GET') {
    try {
      if (typeof driverId !== 'string' || !driverId) throw new Error('INVALID_DRIVER_ASSIGNMENT')
      await resolveDriverAssignment(prisma, tenant, driverId)
    } catch {
      return res.status(400).json({ error: 'Pick a driver from your team.', field: 'driverId' })
    }
  }
  const driver = driverId as string

  if (req.method === 'DELETE') {
    await prisma.delivery.updateMany({
      where: { AND: [tenant.resourceWhere, { assignedDriverId: driver, stopOrder: { not: null } }] },
      data: { stopOrder: null },
    })
    return res.json({ success: true })
  }

  const [apiKey, team] = await Promise.all([
    loadMapsKey(),
    prisma.team.findUnique({ where: { id: teamId }, select: { address: true, timeZone: true } }),
  ])

  if (req.method === 'GET') {
    const stops = driverId ? await todaysStops(tenant.resourceWhere, driver, team?.timeZone) : []
    return res.json({ ready: Boolean(apiKey), startAddress: team?.address ?? '', stops })
  }

  const parsed = planSchema.safeParse(req.body ?? {})
  if (!parsed.success) return res.status(400).json({ error: 'Check the form and try again.' })
  if (!apiKey) return res.status(503).json({ error: 'Best route isn’t turned on yet.', code: 'MAPS_NOT_SET_UP' })
  const blocked = await newWorkBlockedReason(tenant.ownerId, tenant.role === 'OWNER')
  if (blocked) return res.status(402).json({ error: blocked, code: 'SUBSCRIPTION_REQUIRED' })

  const startAddress = parsed.data.startAddress || team?.address || ''
  if (!startAddress)
    return res.status(400).json({ error: 'Enter the address the driver leaves from.', field: 'startAddress' })
  const stops = await todaysStops(tenant.resourceWhere, driver, team?.timeZone)
  if (stops.length < 2)
    return res.status(400).json({
      error: stops.length ? 'There is only one stop today, so there is nothing to sort.' : 'No stops for today.',
      field: 'driverId',
    })
  if (stops.length > MAX_ROUTE_STOPS)
    return res.status(400).json({
      error: `Best route sorts up to ${MAX_ROUTE_STOPS} stops at a time, and this driver has ${stops.length === 100 ? '100 or more' : stops.length}. Give some to another driver.`,
      field: 'driverId',
    })
  const plannedToday = await prisma.auditLog.count({
    where: { teamId, entityType: 'route', action: 'planned', createdAt: { gte: new Date(Date.now() - DAY_MS) } },
  })
  if (plannedToday >= PLANS_PER_DAY)
    return res
      .status(429)
      .json({ error: `That’s ${PLANS_PER_DAY} routes in one day, which is the limit. Try again tomorrow.` })

  let route
  try {
    route = await planFastestOrder(
      apiKey,
      startAddress,
      stops.map((stop) => stop.address)
    )
  } catch (error) {
    if (error instanceof RouteNotFoundError) {
      if (error.start)
        return res.status(400).json({
          error: 'Google Maps can’t find the start address. Add the city and postal code.',
          field: 'startAddress',
        })
      const names = error.stops.flatMap((index) => (stops[index] ? [stops[index].customer] : []))
      return res.status(400).json({
        error: names.length
          ? `Google Maps can’t find the address for ${names.join(', ')}. Fix it and try again.`
          : 'Google Maps can’t drive between these addresses. Check that each one has a street, city and postal code.',
      })
    }
    console.error('Best route failed:', error instanceof GoogleRoutesError ? error.message : 'unknown error')
    return res
      .status(502)
      .json({ error: 'Google Maps didn’t answer. Your stops are unchanged. Try again in a minute.' })
  }

  const planned = route.order.map((index, position) => ({ ...stops[index], stopOrder: position + 1 }))
  await runWrites(async (db) => {
    // Clearing first means a half-finished save falls back to the order the stops are due.
    await db.delivery.updateMany({
      where: { AND: [tenant.resourceWhere, { assignedDriverId: driver, stopOrder: { not: null } }] },
      data: { stopOrder: null },
    })
    for (const stop of planned)
      await db.delivery.updateMany({
        // Skip a stop that moved to someone else while Google was working.
        where: { AND: [tenant.resourceWhere, { id: stop.id, assignedDriverId: driver }] },
        data: { stopOrder: stop.stopOrder },
      })
    if (startAddress !== team?.address) await db.team.update({ where: { id: teamId }, data: { address: startAddress } })
    await logActivity(db, {
      userId: session.user.id,
      teamId,
      userName: session.user.name,
      userRole: tenant.role,
      action: 'planned',
      entityType: 'route',
      entityId: driver,
      description: `Planned the best route for ${planned.length} stops`,
    })
  })
  return res.json({
    ready: true,
    startAddress,
    stops: planned,
    drivingMinutes: Math.round(route.drivingSeconds / 60),
    checkAddresses: route.unsure.flatMap((index) => (stops[index] ? [stops[index].customer] : [])),
  })
}
