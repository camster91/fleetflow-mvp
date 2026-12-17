import { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '../../../lib/prisma'
import { runWrites } from '../../../lib/runWrites'
import { dbToDelivery, deliveryToDb, logActivity } from '../../../lib/fleet'
import type { Delivery } from '../../../lib/fleet'
import { deliveryCreateSchema, invalidDeliveryFields } from '../../../lib/deliveryTransitions'
import { requireTenantContext, assertSameOrigin } from '../../../lib/apiAuth'
import { canAssignDrivers, canManageDeliveries, canViewDeliveries } from '../../../lib/permissions'
import { resolveDriverAssignment } from '../../../lib/driverAssignment'
import { assignedResourceWhere, driverDeliveryDto, isDriverRole } from '../../../lib/driverScope'
import { beginIdempotentRequest } from '../../../lib/idempotency'
import { newWorkBlockedReason } from '../../../lib/billing'
import {
  DELIVERY_LIST_SPEC,
  DELIVERY_STATUSES,
  DELIVERY_STATUS_GROUPS,
  parseListQuery,
  scopedWhere,
} from '../../../lib/listQuery'
import type { Prisma } from '@prisma/client'

/** Whole-scope counts per status for the list page stat cards and filter chips. */
async function deliverySummary(scope: object) {
  const [total, ...counts] = await Promise.all([
    prisma.delivery.count({ where: scope }),
    ...DELIVERY_STATUSES.map((status) => prisma.delivery.count({ where: scopedWhere(scope, [{ status }]) })),
  ])
  const byStatus: Record<string, number> = Object.fromEntries(
    DELIVERY_STATUSES.map((status, index) => [status, counts[index]])
  )
  // Grouped filters (on the road, problems) count every status they cover.
  for (const [group, statuses] of Object.entries(DELIVERY_STATUS_GROUPS))
    byStatus[group] = statuses.reduce((sum, status) => sum + (byStatus[status] ?? 0), 0)
  return { total, byStatus }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const context = await requireTenantContext(req, res)
  if (!context) return
  const { session, tenant } = context
  const userId = session.user.id
  if (!assertSameOrigin(req, res)) return

  if (req.method === 'GET') {
    if (!canViewDeliveries(tenant.role)) return res.status(403).json({ error: 'Forbidden' })
    const parsed = parseListQuery(req.query, DELIVERY_LIST_SPEC)
    if (!parsed.ok) return res.status(400).json({ error: parsed.error })
    const { page, limit, skip, conditions, orderBy } = parsed.value

    const scope = assignedResourceWhere(tenant.resourceWhere, tenant.role, userId)
    const where = scopedWhere(scope, conditions)
    const [deliveries, total, summary] = await Promise.all([
      prisma.delivery.findMany({
        where,
        orderBy: orderBy as Prisma.DeliveryOrderByWithRelationInput[],
        skip,
        take: limit,
      }),
      prisma.delivery.count({ where }),
      parsed.value.summary ? deliverySummary(scope) : undefined,
    ])
    return res.json({
      data: deliveries.map((item) => (isDriverRole(tenant.role) ? driverDeliveryDto(item) : dbToDelivery(item))),
      total,
      page,
      limit,
      hasMore: skip + limit < total,
      ...(summary ? { summary } : {}),
    })
  }

  if (req.method === 'POST') {
    if (!canManageDeliveries(tenant.role)) return res.status(403).json({ error: 'Forbidden' })
    // After the free trial, without a subscription, new deliveries wait; existing ones keep working.
    const blocked = await newWorkBlockedReason(tenant.ownerId, tenant.role === 'OWNER')
    if (blocked) return res.status(402).json({ error: blocked, code: 'SUBSCRIPTION_REQUIRED' })
    const idempotency = await beginIdempotentRequest(req, res, { tenant, userId, route: 'POST /api/deliveries' })
    if (!idempotency.proceed) return
    const parsed = deliveryCreateSchema.safeParse(req.body ?? {})
    if (!parsed.success)
      return res.status(400).json({ error: 'Invalid delivery', fields: invalidDeliveryFields(parsed.error) })
    // Only validated fields reach the database; the driver name is derived from the assignment.
    const { driver: _driver, ...body } = parsed.data
    if (Object.prototype.hasOwnProperty.call(body, 'assignedDriverId') && !canAssignDrivers(tenant.role))
      return res.status(403).json({ error: 'Forbidden' })
    let assignment
    try {
      assignment = await resolveDriverAssignment(prisma, tenant, body.assignedDriverId)
    } catch {
      return res.status(400).json({ error: 'Invalid driver assignment' })
    }
    const mapped = deliveryToDb({ ...body, driver: assignment.driver } as Omit<Delivery, 'id'>, tenant.ownerId)
    const data = { ...mapped, ...assignment, ownerId: tenant.ownerId, teamId: tenant.teamId }
    const delivery = await runWrites(async (tx) => {
      await idempotency.reserve(tx)
      const created = await tx.delivery.create({ data })
      await logActivity(tx, {
        userId,
        teamId: tenant.teamId,
        userName: session.user.name,
        userRole: tenant.role,
        action: 'created',
        entityType: 'delivery',
        entityId: created.id,
        entityName: created.customer,
        description: `Delivery for "${created.customer}" was created`,
      })
      await idempotency.store(tx, 201, dbToDelivery(created))
      return created
    }).catch(idempotency.replayOnConflict)
    if (!delivery) return
    return res.status(201).json(dbToDelivery(delivery))
  }

  res.status(405).json({ error: 'Method not allowed' })
}
