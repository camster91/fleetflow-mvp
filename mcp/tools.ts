/**
 * Every Stopline feature an AI app can use, as MCP tools.
 *
 * Each tool is a thin door onto an existing API route: it only shapes the request. The route
 * does all validation, permission checks and writes, so an AI can never do more than the person
 * who connected it could do in the app. Input shapes reuse the routes' own Zod schemas.
 */
import { z } from 'zod'
import { deliveryCreateSchema, deliveryStatusTransitionSchema, deliveryUpdateSchema } from '../lib/deliveryTransitions'
import {
  clientBodySchema,
  maintenanceBodySchema,
  maintenanceCreateValuesSchema,
  vehicleBodySchema,
} from '../lib/validation'
import { profileUpdateSchema } from '../lib/settingsValidation'
import {
  CLIENT_TYPES,
  DELIVERY_STATUS_GROUPS,
  DELIVERY_STATUSES,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATES,
  VEHICLE_STATUSES,
} from '../lib/listQuery'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface ApiCall {
  method: HttpMethod
  path: string
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
}

export interface ToolDef {
  name: string
  title: string
  description: string
  /** Zod raw shape for the tool's arguments (workspaceId is added to every tool automatically). */
  input: z.ZodRawShape
  /** True for tools that only read. */
  readOnly?: boolean
  /** True for tools that remove data or access. */
  destructive?: boolean
  /** Builds the API request from the tool's arguments. */
  call: (args: Record<string, unknown>) => ApiCall
  /**
   * For routes that save the whole record (the app's screens send every field): read the current
   * record first and send it back with the changes on top, so fields the AI left out are kept.
   */
  mergeWithCurrent?: {
    read: (args: Record<string, unknown>) => ApiCall
    /** Fields of the current record not to send back (ids, timestamps, the driver assignment). */
    omit: string[]
  }
}

const id = (what: string) => z.string().min(1).max(64).describe(`The ${what} id`)
const enc = (value: unknown) => encodeURIComponent(String(value))

/** Paging, search and sort options shared by the list tools. */
function listShape(sorts: readonly string[], filters: z.ZodRawShape): z.ZodRawShape {
  return {
    search: z.string().max(100).optional().describe('Text to search for'),
    ...filters,
    sort: z.enum(sorts as [string, ...string[]]).optional(),
    order: z.enum(['asc', 'desc']).optional(),
    page: z.number().int().min(1).optional(),
    limit: z.number().int().min(1).max(200).optional().describe('Rows per page, up to 200 (default 50)'),
  }
}

function listQuery(args: Record<string, unknown>, filterKeys: string[]) {
  const query: ApiCall['query'] = {
    q: args.search as string | undefined,
    sort: args.sort as string | undefined,
    order: args.order as string | undefined,
    page: args.page as number | undefined,
    limit: args.limit as number | undefined,
    summary: true,
  }
  for (const key of filterKeys) query[key] = args[key] as string | undefined
  return query
}

/** Splits `{ id, ...fields }` so the id goes in the URL and the rest in the body. */
function withoutId(args: Record<string, unknown>, key = 'id') {
  const { [key]: _id, ...rest } = args
  return rest
}

const text = (max: number) => z.string().max(max)
const dateText = z.string().max(40).describe('Date, YYYY-MM-DD')
const location = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    address: text(500).optional(),
    notes: text(2000).optional(),
  })
  .describe('Map point')
const contact = z.object({
  name: text(200),
  phone: text(50).optional(),
  email: text(254).optional(),
  department: text(200).optional(),
  availability: text(200).optional(),
})

/** Every client field the app stores (the clients routes save what they are sent). */
const clientFields: z.ZodRawShape = {
  ...clientBodySchema.shape,
  type: z.enum(CLIENT_TYPES).optional(),
  website: text(500).optional(),
  businessHours: text(500).optional(),
  notes: text(2000).optional(),
  lastDeliveryDate: dateText.optional(),
  deliveryFrequency: z.enum(['daily', 'weekly', 'bi-weekly', 'monthly', 'as-needed']).optional(),
  rating: z.number().min(0).max(5).optional(),
  contactPerson: contact.optional(),
  preferredDeliveryTimes: z.array(text(100)).max(20).optional(),
  accessCodes: z.array(text(100)).max(50).optional(),
  specialRequirements: z.array(text(500)).max(50).optional(),
  primaryLocation: location.optional(),
  parkingLocation: location.optional(),
  dropoffLocation: location.optional(),
  parkingInstructions: text(2000).optional(),
  dropoffInstructions: text(2000).optional(),
  securityNotes: text(2000).optional(),
}

/** Every vehicle field the app stores. */
const vehicleFields: z.ZodRawShape = {
  ...vehicleBodySchema.omit({ driver: true }).shape,
  eta: text(100).nullable().optional(),
  maintenanceDue: z.boolean().optional(),
  year: z.number().int().min(1900).max(2100).nullable().optional(),
  fuelLevel: z.number().min(0).max(100).nullable().optional().describe('Percent'),
  lastService: dateText.nullable().optional(),
  nextService: dateText.nullable().optional(),
}

const TEAM_ROLES = ['ADMIN', 'MANAGER', 'DISPATCHER', 'TECHNICIAN', 'DRIVER', 'MEMBER', 'VIEWER'] as const
/** The current record minus `omit`, with `changes` on top. */
export function mergeChanges(current: unknown, changes: unknown, omit: string[]): Record<string, unknown> {
  const base: Record<string, unknown> = {}
  if (current && typeof current === 'object') {
    for (const [key, value] of Object.entries(current)) {
      if (!omit.includes(key) && value !== undefined) base[key] = value
    }
  }
  return { ...base, ...(changes as Record<string, unknown>) }
}

const CONFIRM_DELETE = 'Only call this after the person has clearly said yes to deleting this exact item.'

export const TOOLS: ToolDef[] = [
  // ─── Account and workspaces ──────────────────────────────────────────────
  {
    name: 'get_me',
    title: 'Who am I',
    description: 'Shows the signed-in person: name, email and account role.',
    input: {},
    readOnly: true,
    call: () => ({ method: 'GET', path: '/api/auth/me' }),
  },
  {
    name: 'list_workspaces',
    title: 'List workspaces',
    description:
      'Lists the workspaces (teams) this person belongs to, with their role in each. Pass a workspace id as workspaceId to any other tool to work in that workspace.',
    input: {},
    readOnly: true,
    call: () => ({ method: 'GET', path: '/api/team/workspaces' }),
  },
  {
    name: 'create_workspace',
    title: 'Create a workspace',
    description: 'Creates a new workspace (team) owned by this person.',
    input: { name: z.string().trim().min(2).max(80).describe('Workspace name, usually the business name') },
    call: (a) => ({ method: 'POST', path: '/api/team/create', body: { name: a.name } }),
  },
  {
    name: 'get_profile',
    title: 'Get profile and preferences',
    description: 'Shows the person’s profile, notification settings and app preferences.',
    input: {},
    readOnly: true,
    call: () => ({ method: 'GET', path: '/api/settings/profile' }),
  },
  {
    name: 'update_profile',
    title: 'Update profile and preferences',
    description: 'Changes the person’s name, company, phone, bio, notification settings or app preferences.',
    input: profileUpdateSchema.innerType().shape,
    call: (a) => ({ method: 'PUT', path: '/api/settings/profile', body: a }),
  },
  {
    name: 'get_security_settings',
    title: 'Get security settings',
    description:
      'Shows whether two-step sign-in is on and other security status. Passwords and two-step sign-in can only be changed in the app.',
    input: {},
    readOnly: true,
    call: () => ({ method: 'GET', path: '/api/auth/security-settings' }),
  },

  // ─── Today ────────────────────────────────────────────────────────────────
  {
    name: 'get_dashboard',
    title: 'Today at a glance',
    description:
      'The dashboard: deliveries that are unassigned, on the road, running into problems or delivered today, plus vehicles and maintenance that need attention. Start here for "how is today going?".',
    input: {},
    readOnly: true,
    call: () => ({ method: 'GET', path: '/api/dashboard/context' }),
  },

  // ─── Deliveries ───────────────────────────────────────────────────────────
  {
    name: 'list_deliveries',
    title: 'List deliveries',
    description:
      'Lists deliveries (stops) with search, status filter, sorting and paging. Status "on-road" means picked up or in transit; "problem" means failed or delayed.',
    input: listShape(['createdAt', 'customer', 'status', 'scheduledTime'], {
      status: z
        .enum([...DELIVERY_STATUSES, ...(Object.keys(DELIVERY_STATUS_GROUPS) as string[])] as [string, ...string[]])
        .optional(),
    }),
    readOnly: true,
    call: (a) => ({ method: 'GET', path: '/api/deliveries', query: listQuery(a, ['status']) }),
  },
  {
    name: 'get_delivery',
    title: 'Get a delivery',
    description: 'Shows one delivery with its address, driver, contact, access notes, photos and status.',
    input: { id: id('delivery') },
    readOnly: true,
    call: (a) => ({ method: 'GET', path: `/api/deliveries/${enc(a.id)}` }),
  },
  {
    name: 'get_delivery_history',
    title: 'Get delivery history',
    description: 'Shows every status change on a delivery, with who made it and when.',
    input: { id: id('delivery') },
    readOnly: true,
    call: (a) => ({ method: 'GET', path: `/api/deliveries/${enc(a.id)}/events` }),
  },
  {
    name: 'create_delivery',
    title: 'Add a delivery',
    description:
      'Adds a delivery stop. Customer and address are required. To give it to a driver, pass assignedDriverId from list_drivers. Dates are ISO strings.',
    input: deliveryCreateSchema.shape,
    call: (a) => ({ method: 'POST', path: '/api/deliveries', body: a }),
  },
  {
    name: 'update_delivery',
    title: 'Edit a delivery',
    description:
      'Changes any delivery fields: customer, address, driver (assignedDriverId, or null to unassign), times, notes, contact, access codes and more. Send only the fields to change.',
    input: deliveryUpdateSchema.omit({ id: true, driver: true }).extend({ id: id('delivery') }).shape,
    call: (a) => ({ method: 'PUT', path: `/api/deliveries/${enc(a.id)}`, body: withoutId(a) }),
  },
  {
    name: 'update_delivery_status',
    title: 'Update delivery status',
    description:
      'Moves a delivery along: pending, picked-up, in-transit, delivered, failed or cancelled, with an optional note. This is what a driver does from their phone. Use update_delivery to mark it delayed.',
    input: deliveryStatusTransitionSchema.extend({
      id: id('delivery'),
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
    }).shape,
    call: (a) => ({ method: 'PATCH', path: `/api/deliveries/${enc(a.id)}/status`, body: withoutId(a) }),
  },
  {
    name: 'delete_delivery',
    title: 'Delete a delivery',
    description: `Deletes a delivery for good. ${CONFIRM_DELETE}`,
    input: { id: id('delivery') },
    destructive: true,
    call: (a) => ({ method: 'DELETE', path: `/api/deliveries/${enc(a.id)}` }),
  },
  {
    name: 'list_drivers',
    title: 'List drivers',
    description: 'Lists the drivers who can be given deliveries and vehicles, with their ids.',
    input: {},
    readOnly: true,
    call: () => ({ method: 'GET', path: '/api/drivers' }),
  },

  // ─── Best route ───────────────────────────────────────────────────────────
  {
    name: 'get_route',
    title: 'See a driver’s route',
    description:
      'Shows a driver’s open stops for today in the order they will drive them, the saved start address, and whether Best route is turned on (ready).',
    input: { driverId: id('driver') },
    readOnly: true,
    call: (a) => ({ method: 'GET', path: '/api/routes', query: { driverId: a.driverId as string } }),
  },
  {
    name: 'plan_route',
    title: 'Plan the best route',
    description:
      'Puts a driver’s open stops for today (2 to 25) in the fastest driving order, there and back. It goes by driving time, not by due times. startAddress is only needed the first time or when it changes.',
    input: {
      driverId: id('driver'),
      startAddress: text(500).optional().describe('Full address the driver leaves from and comes back to'),
    },
    call: (a) => ({ method: 'POST', path: '/api/routes', body: a }),
  },
  {
    name: 'clear_route',
    title: 'Undo the best route',
    description:
      'Puts a driver’s stops back in the order they are due. No delivery is changed or deleted, and the route can be planned again.',
    input: { driverId: id('driver') },
    destructive: true,
    call: (a) => ({ method: 'DELETE', path: '/api/routes', query: { driverId: a.driverId as string } }),
  },

  // ─── Vehicles ─────────────────────────────────────────────────────────────
  {
    name: 'list_vehicles',
    title: 'List vehicles',
    description: 'Lists vehicles with search, status and maintenance-due filters, sorting and paging.',
    input: listShape(['createdAt', 'name', 'status', 'mileage'], {
      status: z.enum(VEHICLE_STATUSES).optional(),
      maintenanceDue: z.enum(['true', 'false']).optional(),
    }),
    readOnly: true,
    call: (a) => ({ method: 'GET', path: '/api/vehicles', query: listQuery(a, ['status', 'maintenanceDue']) }),
  },
  {
    name: 'get_vehicle',
    title: 'Get a vehicle',
    description: 'Shows one vehicle with its full details, driver, maintenance and recent activity.',
    input: { id: id('vehicle') },
    readOnly: true,
    call: (a) => ({ method: 'GET', path: `/api/vehicles/${enc(a.id)}/details` }),
  },
  {
    name: 'create_vehicle',
    title: 'Add a vehicle',
    description: 'Adds a vehicle. Name is required. To give it to a driver, pass assignedDriverId from list_drivers.',
    input: { ...vehicleFields, name: z.string().min(1).max(120) },
    call: (a) => ({ method: 'POST', path: '/api/vehicles', body: a }),
  },
  {
    name: 'update_vehicle',
    title: 'Edit a vehicle',
    description:
      'Changes a vehicle’s name, status, driver (assignedDriverId, or null to unassign), location, mileage, type or plate. Send only the fields to change.',
    input: { ...vehicleFields, id: id('vehicle') },
    call: (a) => ({ method: 'PUT', path: `/api/vehicles/${enc(a.id)}`, body: withoutId(a) }),
    mergeWithCurrent: {
      read: (a) => ({ method: 'GET', path: `/api/vehicles/${enc(a.id)}` }),
      omit: ['id', 'driver', 'assignedDriverId', 'lastUpdated', 'createdAt', 'updatedAt'],
    },
  },
  {
    name: 'delete_vehicle',
    title: 'Delete a vehicle',
    description: `Deletes a vehicle for good. ${CONFIRM_DELETE}`,
    input: { id: id('vehicle') },
    destructive: true,
    call: (a) => ({ method: 'DELETE', path: `/api/vehicles/${enc(a.id)}` }),
  },

  // ─── Maintenance ──────────────────────────────────────────────────────────
  {
    name: 'list_maintenance',
    title: 'List maintenance',
    description:
      'Lists vehicle maintenance tasks with search, state (overdue, upcoming, completed), priority and due-date range filters, sorting and paging.',
    input: listShape(['dueDate', 'createdAt', 'title', 'vehicle'], {
      state: z.enum(MAINTENANCE_STATES).optional(),
      priority: z.enum(MAINTENANCE_PRIORITIES).optional(),
      dueFrom: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .describe('First due date, YYYY-MM-DD'),
      dueTo: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .describe('Last due date, YYYY-MM-DD'),
    }),
    readOnly: true,
    call: (a) => ({
      method: 'GET',
      path: '/api/maintenance',
      query: listQuery(a, ['state', 'priority', 'dueFrom', 'dueTo']),
    }),
  },
  {
    name: 'get_maintenance',
    title: 'Get a maintenance task',
    description: 'Shows one maintenance task.',
    input: { id: id('maintenance task') },
    readOnly: true,
    call: (a) => ({ method: 'GET', path: `/api/maintenance/${enc(a.id)}` }),
  },
  {
    name: 'create_maintenance',
    title: 'Schedule maintenance',
    description:
      'Schedules a maintenance task for a vehicle. vehicle is the vehicle’s name exactly as in list_vehicles; dueDate is YYYY-MM-DD.',
    input: maintenanceCreateValuesSchema.shape,
    call: (a) => ({ method: 'POST', path: '/api/maintenance', body: a }),
  },
  {
    name: 'update_maintenance',
    title: 'Edit maintenance',
    description: 'Changes a maintenance task, or marks it done with completed: true. Send only the fields to change.',
    input: {
      ...maintenanceCreateValuesSchema.omit({ vehicle: true }).partial().shape,
      ...maintenanceBodySchema.shape,
      id: id('maintenance task'),
    },
    call: (a) => ({ method: 'PUT', path: `/api/maintenance/${enc(a.id)}`, body: withoutId(a) }),
  },
  {
    name: 'delete_maintenance',
    title: 'Delete maintenance',
    description: `Deletes a maintenance task for good. ${CONFIRM_DELETE}`,
    input: { id: id('maintenance task') },
    destructive: true,
    call: (a) => ({ method: 'DELETE', path: `/api/maintenance/${enc(a.id)}` }),
  },

  // ─── Clients ──────────────────────────────────────────────────────────────
  {
    name: 'list_clients',
    title: 'List clients',
    description: 'Lists the places you deliver to, with search, type filter, sorting and paging.',
    input: listShape(['name', 'createdAt', 'type', 'rating'], { type: z.enum(CLIENT_TYPES).optional() }),
    readOnly: true,
    call: (a) => ({ method: 'GET', path: '/api/clients', query: listQuery(a, ['type']) }),
  },
  {
    name: 'get_client',
    title: 'Get a client',
    description: 'Shows one client with contacts and access notes.',
    input: { id: id('client') },
    readOnly: true,
    call: (a) => ({ method: 'GET', path: `/api/clients/${enc(a.id)}` }),
  },
  {
    name: 'create_client',
    title: 'Add a client',
    description: `Adds a client (a place you deliver to). Name and address are required. Type is one of: ${CLIENT_TYPES.join(', ')}.`,
    input: { ...clientFields, name: z.string().min(1).max(200), address: z.string().min(1).max(500) },
    call: (a) => ({ method: 'POST', path: '/api/clients', body: a }),
  },
  {
    name: 'update_client',
    title: 'Edit a client',
    description: 'Changes a client’s details. Send only the fields to change.',
    input: { ...clientFields, id: id('client') },
    call: (a) => ({ method: 'PUT', path: `/api/clients/${enc(a.id)}`, body: withoutId(a) }),
    mergeWithCurrent: {
      read: (a) => ({ method: 'GET', path: `/api/clients/${enc(a.id)}` }),
      omit: ['id', 'created', 'updated'],
    },
  },
  {
    name: 'delete_client',
    title: 'Delete a client',
    description: `Deletes a client for good. ${CONFIRM_DELETE}`,
    input: { id: id('client') },
    destructive: true,
    call: (a) => ({ method: 'DELETE', path: `/api/clients/${enc(a.id)}` }),
  },

  // ─── Team ─────────────────────────────────────────────────────────────────
  {
    name: 'list_team',
    title: 'List team members',
    description: 'Lists everyone on the team, including pending invites, with their roles and member ids.',
    input: {},
    readOnly: true,
    call: () => ({ method: 'GET', path: '/api/team' }),
  },
  {
    name: 'invite_team_members',
    title: 'Invite people',
    description:
      'Invites up to 20 people by email. No email is sent: use get_invite_link afterwards to get each person’s sign-up link to share by text or email. Role defaults to DRIVER. On the paid plan, drivers above the included number add to the monthly bill once they join, so say so before inviting a driver.',
    input: {
      teamId: id('workspace (team)').describe('The workspace id from list_workspaces'),
      emails: z.array(z.string().email().max(254)).min(1).max(20),
      role: z.enum(TEAM_ROLES).optional(),
      message: z.string().max(1000).optional(),
    },
    call: (a) => ({ method: 'POST', path: '/api/team/invite', body: a }),
  },
  {
    name: 'get_invite_link',
    title: 'Get an invite link',
    description:
      'Makes the link an invited person uses to join the team. Only for people who have not joined yet. Share it with that person only. The result path is relative to the app address.',
    input: { memberId: id('team member') },
    call: (a) => ({ method: 'POST', path: '/api/team/member-link', body: { memberId: a.memberId, inviteOnly: true } }),
  },
  {
    name: 'change_member_role',
    title: 'Change a member’s role',
    description: 'Changes a team member’s role.',
    input: { memberId: id('team member'), role: z.enum(TEAM_ROLES) },
    call: (a) => ({ method: 'PUT', path: '/api/team', body: { memberId: a.memberId, role: a.role } }),
  },
  {
    name: 'remove_team_member',
    title: 'Remove a member',
    description: `Removes someone from the team and unassigns their deliveries and vehicles. ${CONFIRM_DELETE}`,
    input: { memberId: id('team member') },
    destructive: true,
    call: (a) => ({ method: 'DELETE', path: '/api/team', body: { memberId: a.memberId } }),
  },
]

/** Accepted values for the optional workspaceId argument every tool takes. */
export const workspaceIdShape = {
  workspaceId: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe('Workspace to act in (from list_workspaces). Leave out to use the workspace picked when connecting.'),
}
