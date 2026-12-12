/**
 * Permission utilities for team-based access control
 */

import { TeamRole } from '../types'

/**
 * Three roles cover the jobs: Admin (runs the business, manages the team), Dispatcher (runs the day:
 * deliveries, drivers, vehicles, maintenance, clients) and Driver (their own stops). The owner shows
 * as Owner. Older roles stay in the database and are read as the closest of the three, never as a
 * role with more access than an admin gave: managers and technicians become dispatchers; members
 * and viewers, who could not change anything, become drivers.
 */
export const TEAM_ROLE_CHOICES: TeamRole[] = ['ADMIN', 'DISPATCHER', 'DRIVER']

const CURRENT_ROLE: Record<string, TeamRole> = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MANAGER: 'DISPATCHER',
  DISPATCHER: 'DISPATCHER',
  TECHNICIAN: 'DISPATCHER',
  DRIVER: 'DRIVER',
  MEMBER: 'DRIVER',
  VIEWER: 'DRIVER',
}

/** The current role for a stored role value, or undefined for anything unknown. */
export function normalizeTeamRole(role: unknown): TeamRole | undefined {
  return typeof role === 'string' && Object.prototype.hasOwnProperty.call(CURRENT_ROLE, role)
    ? CURRENT_ROLE[role]
    : undefined
}

/** Stored values that read as Driver, for database queries that look for drivers. */
export const DRIVER_ROLE_VALUES = Object.keys(CURRENT_ROLE).filter((role) => CURRENT_ROLE[role] === 'DRIVER')

/**
 * Check if a role can manage vehicles (add, edit, delete, assign)
 */
export function canManageVehicles(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER'].includes(role)
}

/**
 * Check if a role can view vehicles
 */
export function canViewVehicles(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'DRIVER', 'MEMBER', 'VIEWER'].includes(role)
}

const OPERATIONAL_MANAGERS: TeamRole[] = ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER']
const BUSINESS_READERS: TeamRole[] = ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'MEMBER', 'VIEWER']

export function canViewBusinessData(role: TeamRole): boolean {
  return BUSINESS_READERS.includes(role)
}

export function canManageClients(role: TeamRole): boolean {
  return OPERATIONAL_MANAGERS.includes(role)
}

export function canManageSOP(role: TeamRole): boolean {
  return OPERATIONAL_MANAGERS.includes(role)
}

export function canManageVendingMachines(role: TeamRole): boolean {
  return OPERATIONAL_MANAGERS.includes(role)
}

export function canManageAnnouncements(role: TeamRole): boolean {
  return OPERATIONAL_MANAGERS.includes(role)
}

/**
 * Check if a role can manage team members (invite, change roles, remove)
 */
export function canManageTeam(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN'].includes(role)
}

/**
 * Check if a role can view team members
 */
export function canViewTeam(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'MEMBER', 'VIEWER'].includes(role)
}

/**
 * Check if a role can view reports and analytics
 */
export function canViewReports(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'MEMBER'].includes(role)
}

/**
 * Check if a role can manage billing and subscriptions
 */
/**
 * Subscriptions belong to the workspace owner's own account and cover all of their workspaces, so
 * only the owner may check out, cancel or open the payment portal; a team admin must not change
 * billing for the owner's other workspaces or see their payment details.
 */
export function canManageBilling(role: TeamRole): boolean {
  return role === 'OWNER'
}

/**
 * Check if a role can view billing information
 */
export function canViewBilling(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER'].includes(role)
}

/**
 * Check if a role can manage settings
 */
export function canManageSettings(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN'].includes(role)
}

/**
 * Check if a role can manage maintenance schedules
 */
export function canManageMaintenance(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'TECHNICIAN'].includes(role)
}

/**
 * Check if a role can view maintenance schedules
 */
export function canViewMaintenance(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'TECHNICIAN', 'DRIVER', 'MEMBER', 'VIEWER'].includes(role)
}

/**
 * Check if a role can manage deliveries
 */
export function canManageDeliveries(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER'].includes(role)
}

/**
 * Check if a role can view deliveries
 */
export function canViewDeliveries(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'DRIVER', 'MEMBER', 'VIEWER'].includes(role)
}

/**
 * Check if a role can manage drivers
 */
export function canManageDrivers(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER'].includes(role)
}
export function canViewClients(role: TeamRole): boolean {
  return [...BUSINESS_READERS, 'DISPATCHER'].includes(role)
}
export function canViewSOP(role: TeamRole): boolean {
  return [...BUSINESS_READERS, 'TECHNICIAN', 'DRIVER'].includes(role)
}

/** Assignment is narrower than general operational write access. */
export function canAssignDrivers(role: TeamRole | 'DISPATCH' | 'MAINTENANCE'): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'DISPATCH'].includes(role)
}

/**
 * Check if a role can view drivers
 */
export function canViewDrivers(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER', 'DISPATCHER', 'MEMBER', 'VIEWER'].includes(role)
}

/**
 * Check if a role can export data
 */
export function canExportData(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER'].includes(role)
}

/**
 * Check if a role can access API
 */
export function canAccessApi(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN', 'MANAGER'].includes(role)
}

/**
 * Check if a role can manage integrations
 */
export function canManageIntegrations(role: TeamRole): boolean {
  return ['OWNER', 'ADMIN'].includes(role)
}

/**
 * Check if a role can delete the team/organization
 */
export function canDeleteTeam(role: TeamRole): boolean {
  return role === 'OWNER'
}

/**
 * Get the display name for a role
 */
export function getRoleDisplayName(role: TeamRole): string {
  const names: Record<TeamRole, string> = {
    OWNER: 'Owner',
    ADMIN: 'Admin',
    MANAGER: 'Manager',
    DISPATCHER: 'Dispatcher',
    TECHNICIAN: 'Technician',
    DRIVER: 'Driver',
    MEMBER: 'Member',
    VIEWER: 'Viewer',
  }
  return names[role] || role
}

/**
 * Get the description for a role
 */
export function getRoleDescription(role: TeamRole): string {
  const descriptions: Record<TeamRole, string> = {
    OWNER: 'Full access to everything including team deletion',
    ADMIN: 'Everything, including the team and settings',
    MANAGER: 'Can manage vehicles, drivers, and maintenance',
    DISPATCHER: 'Plans deliveries, assigns drivers, and keeps vehicles, maintenance and clients up to date',
    TECHNICIAN: 'Can review and update maintenance work',
    DRIVER: 'Sees and updates their own stops on their phone',
    MEMBER: 'Can view and update assigned items',
    VIEWER: 'View-only access to all data',
  }
  return descriptions[role] || ''
}

/**
 * Get the color for a role badge
 */
export function getRoleColor(role: TeamRole): string {
  const colors: Record<TeamRole, string> = {
    OWNER: 'bg-purple-100 text-purple-800 border-purple-200',
    ADMIN: 'bg-red-100 text-red-800 border-red-200',
    MANAGER: 'bg-blue-100 text-blue-800 border-blue-200',
    DISPATCHER: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    TECHNICIAN: 'bg-amber-100 text-amber-800 border-amber-200',
    DRIVER: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    MEMBER: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    VIEWER: 'bg-slate-100 text-slate-800 border-slate-200',
  }
  return colors[role] || 'bg-slate-100 text-slate-800'
}

/**
 * Get all available roles with their metadata
 */
export function getAllRoles(): Array<{
  value: TeamRole
  label: string
  description: string
  color: string
}> {
  return (['OWNER', ...TEAM_ROLE_CHOICES] as TeamRole[]).map((value) => ({
    value,
    label: getRoleDisplayName(value),
    description: getRoleDescription(value),
    color: getRoleColor(value),
  }))
}

/**
 * Check if a role can be assigned by another role
 */
export function canAssignRole(assignerRole: TeamRole, targetRole: TeamRole): boolean {
  // Ownership is represented by Team.ownerId and requires a dedicated transfer.
  // Ordinary role changes may assign only the three current roles.
  if (assignerRole === 'OWNER') return TEAM_ROLE_CHOICES.includes(targetRole)

  // Admins are peers: an admin may give anyone the other two roles.
  if (assignerRole === 'ADMIN') return targetRole === 'DISPATCHER' || targetRole === 'DRIVER'

  // Others cannot assign roles
  return false
}

/**
 * Get assignable roles for a given role
 */
export function getAssignableRoles(assignerRole: TeamRole): TeamRole[] {
  return TEAM_ROLE_CHOICES.filter((role) => canAssignRole(assignerRole, role))
}
