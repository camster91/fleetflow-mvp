import { createMocks } from 'node-mocks-http'

jest.mock('@/lib/apiAuth', () => ({ requireTenantContext: jest.fn(), assertSameOrigin: jest.fn(() => true) }))
jest.mock('@/lib/billing', () => ({ newWorkBlockedReason: jest.fn(async () => null) }))
jest.mock('@/lib/driverAssignment', () => ({ resolveDriverAssignment: jest.fn(async () => ({})) }))
jest.mock('@/lib/mapsSettings', () => ({ loadMapsKey: jest.fn(async () => 'key') }))
jest.mock('@/lib/googleRoutes', () => ({
  ...jest.requireActual('@/lib/googleRoutes'),
  planFastestOrder: jest.fn(),
}))
jest.mock('@/lib/prisma', () => {
  const prisma: Record<string, unknown> = {
    delivery: { findMany: jest.fn(), updateMany: jest.fn() },
    team: { findUnique: jest.fn(), update: jest.fn() },
    auditLog: { count: jest.fn(async () => 0), create: jest.fn() },
    $transaction: jest.fn(async (writes: (db: unknown) => unknown) => writes(prisma)),
  }
  return { prisma }
})

import handler from '@/pages/api/routes'
import { requireTenantContext } from '@/lib/apiAuth'
import { newWorkBlockedReason } from '@/lib/billing'
import { resolveDriverAssignment } from '@/lib/driverAssignment'
import { planFastestOrder, RouteNotFoundError } from '@/lib/googleRoutes'
import { loadMapsKey } from '@/lib/mapsSettings'
import { prisma } from '@/lib/prisma'

const stop = (id: string) => ({ id, customer: `Customer ${id}`, address: `${id} Main St`, stopOrder: null })
const plan = planFastestOrder as jest.Mock
const findStops = prisma.delivery.findMany as jest.Mock
const updateStops = prisma.delivery.updateMany as jest.Mock

const signInAs = (role: string, teamId: string | null = 't1') =>
  (requireTenantContext as jest.Mock).mockResolvedValue({
    session: { user: { id: 'u1', name: 'Pat' } },
    tenant: { ownerId: 'o1', teamId, role, resourceWhere: { teamId } },
  })
const call = async (method: 'GET' | 'POST' | 'DELETE', input: object = {}) => {
  const { req, res } = createMocks(method === 'POST' ? { method, body: input } : { method, query: input as never })
  await handler(req as never, res as never)
  return { status: res._getStatusCode(), body: res._getJSONData() }
}

describe('/api/routes', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    signInAs('DISPATCHER')
    ;(prisma.team.findUnique as jest.Mock).mockResolvedValue({ address: 'Depot', timeZone: 'America/Toronto' })
    ;(prisma.auditLog.count as jest.Mock).mockResolvedValue(0)
    findStops.mockResolvedValue([stop('a'), stop('b'), stop('c')])
    plan.mockResolvedValue({ order: [2, 0, 1], drivingSeconds: 4210, unsure: [1] })
  })

  it('saves Google’s order on the driver’s stops', async () => {
    const { status, body } = await call('POST', { driverId: 'd1' })
    expect(status).toBe(200)
    expect(plan).toHaveBeenCalledWith('key', 'Depot', ['a Main St', 'b Main St', 'c Main St'])
    expect(body.stops.map((s: { id: string }) => s.id)).toEqual(['c', 'a', 'b'])
    expect(body).toMatchObject({ drivingMinutes: 70, checkAddresses: ['Customer b'] })
    // First the old order is cleared, then each stop gets its place, only while it is still this driver's.
    expect(updateStops.mock.calls[0][0].data).toEqual({ stopOrder: null })
    expect(updateStops.mock.calls.slice(1).map(([args]) => [args.where.AND[1], args.data])).toEqual([
      [{ id: 'c', assignedDriverId: 'd1' }, { stopOrder: 1 }],
      [{ id: 'a', assignedDriverId: 'd1' }, { stopOrder: 2 }],
      [{ id: 'b', assignedDriverId: 'd1' }, { stopOrder: 3 }],
    ])
    expect(updateStops.mock.calls.every(([args]) => args.where.AND[0].teamId === 't1')).toBe(true)
    expect(prisma.team.update).not.toHaveBeenCalled()
  })

  it('remembers a new start address', async () => {
    await call('POST', { driverId: 'd1', startAddress: ' 5 New Rd ' })
    expect(plan.mock.calls[0][1]).toBe('5 New Rd')
    expect(prisma.team.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { address: '5 New Rd' } })
  })

  it('is only for people who plan deliveries', async () => {
    signInAs('DRIVER')
    expect((await call('POST', { driverId: 'd1' })).status).toBe(403)
    expect((await call('GET')).status).toBe(403)
    expect(plan).not.toHaveBeenCalled()
  })

  it('never plans for a driver outside the team', async () => {
    ;(resolveDriverAssignment as jest.Mock).mockRejectedValueOnce(new Error('INVALID_DRIVER_ASSIGNMENT'))
    expect((await call('POST', { driverId: 'stranger' })).status).toBe(400)
    expect(findStops).not.toHaveBeenCalled()
  })

  it('says so plainly when no key is saved', async () => {
    ;(loadMapsKey as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    expect((await call('GET')).body).toMatchObject({ ready: false })
    expect(await call('POST', { driverId: 'd1' })).toMatchObject({ status: 503, body: { code: 'MAPS_NOT_SET_UP' } })
  })

  it.each([
    ['one stop', 1],
    ['too many stops', 26],
  ])('does not call Google for %s', async (_name, count) => {
    findStops.mockResolvedValue(Array.from({ length: count }, (_, i) => stop(String(i))))
    expect((await call('POST', { driverId: 'd1' })).status).toBe(400)
    expect(plan).not.toHaveBeenCalled()
  })

  it('stops at the daily limit and after an ended trial', async () => {
    ;(prisma.auditLog.count as jest.Mock).mockResolvedValueOnce(50)
    expect((await call('POST', { driverId: 'd1' })).status).toBe(429)
    ;(newWorkBlockedReason as jest.Mock).mockResolvedValueOnce('Your free trial has ended.')
    expect((await call('POST', { driverId: 'd1' })).status).toBe(402)
    expect(plan).not.toHaveBeenCalled()
  })

  it('leaves the stops alone when an address can’t be found, and names the customer', async () => {
    plan.mockRejectedValueOnce(new RouteNotFoundError(false, [1]))
    const { status, body } = await call('POST', { driverId: 'd1' })
    expect(status).toBe(400)
    expect(body.error).toContain('Customer b')
    expect(updateStops).not.toHaveBeenCalled()
  })

  it('undoes a route without touching anything else', async () => {
    expect((await call('DELETE', { driverId: 'd1' })).status).toBe(200)
    expect(updateStops).toHaveBeenCalledTimes(1)
    expect(updateStops.mock.calls[0][0].data).toEqual({ stopOrder: null })
  })
})
