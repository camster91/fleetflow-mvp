import {
  canAssignDrivers,
  canManageDeliveries,
  canManageMaintenance,
  canManageVehicles,
  canViewDeliveries,
  canManageTeam,
  canViewMaintenance,
  getAllRoles,
  getAssignableRoles,
  normalizeTeamRole,
} from '../../lib/permissions'
import { teamInviteSchema } from '../../lib/validation'

describe('role dashboard permissions', () => {
  it('lets a dispatcher run the day but not the team', () => {
    expect(canManageDeliveries('DISPATCHER')).toBe(true)
    expect(canManageMaintenance('DISPATCHER')).toBe(true)
    expect(canManageVehicles('DISPATCHER')).toBe(true)
    expect(canManageTeam('DISPATCHER')).toBe(false)
  })
  it('limits technician writes to maintenance', () => {
    expect(canManageMaintenance('TECHNICIAN')).toBe(true)
    expect(canManageDeliveries('TECHNICIAN')).toBe(false)
    expect(canManageVehicles('TECHNICIAN')).toBe(false)
  })
  it('keeps drivers read-only', () => {
    expect(canViewDeliveries('DRIVER')).toBe(true)
    expect(canViewMaintenance('DRIVER')).toBe(true)
    expect(canManageDeliveries('DRIVER')).toBe(false)
    expect(canManageMaintenance('DRIVER')).toBe(false)
    expect(canManageVehicles('DRIVER')).toBe(false)
  })
  it.each(['DISPATCHER', 'TECHNICIAN', 'DRIVER'])('accepts %s as an invitation role', (role) => {
    expect(teamInviteSchema.safeParse({ teamId: 'team-1', emails: ['person@example.test'], role }).success).toBe(true)
  })
  it.each(['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'DISPATCH'] as const)('allows %s to assign drivers', (role) =>
    expect(canAssignDrivers(role)).toBe(true)
  )
  it.each(['TECHNICIAN', 'MAINTENANCE', 'DRIVER', 'VIEWER', 'MEMBER'] as const)(
    'denies %s from assigning drivers',
    (role) => expect(canAssignDrivers(role)).toBe(false)
  )

  it('offers only Admin, Dispatcher and Driver in pickers', () => {
    expect(getAllRoles().map((role) => role.value)).toEqual(['OWNER', 'ADMIN', 'DISPATCHER', 'DRIVER'])
    expect(getAssignableRoles('OWNER')).toEqual(['ADMIN', 'DISPATCHER', 'DRIVER'])
    expect(getAssignableRoles('ADMIN')).toEqual(['DISPATCHER', 'DRIVER'])
    expect(getAssignableRoles('DISPATCHER')).toEqual([])
  })
  it.each([
    ['OWNER', 'OWNER'],
    ['ADMIN', 'ADMIN'],
    ['MANAGER', 'DISPATCHER'],
    ['DISPATCHER', 'DISPATCHER'],
    ['TECHNICIAN', 'DISPATCHER'],
    ['DRIVER', 'DRIVER'],
    ['MEMBER', 'DRIVER'],
    ['VIEWER', 'DRIVER'],
  ])('reads a stored %s role as %s', (stored, current) => expect(normalizeTeamRole(stored)).toBe(current))
  it.each([undefined, null, '', 'driver', 'toString', 'SUPERUSER'])('reads %p as no role', (value) =>
    expect(normalizeTeamRole(value)).toBeUndefined()
  )
})
