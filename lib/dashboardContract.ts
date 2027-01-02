import { z } from 'zod'

/** The Today page lists the stops still to do, so deliveries may hold more rows than the other sources. */
export const TODAY_STOPS_LIMIT = 100
const sourceOf = (max: number) =>
  z
    .object({
      available: z.boolean(),
      error: z.string().nullable().optional(),
      items: z.array(z.record(z.unknown())).max(max),
      total: z.number().int().nonnegative().nullable(),
      truncated: z.boolean().optional(),
    })
    .strict()
const source = sourceOf(10)
const action = z
  .object({
    label: z.string().trim().min(1).max(80),
    href: z
      .string()
      .regex(/^\/(?!\/)[A-Za-z0-9/_-]*(?:\?[A-Za-z0-9._~=&%-]+)?$/)
      .max(200),
  })
  .strict()
const todayCount = z.number().int().nonnegative().nullable()
const today = z
  .object({
    unassigned: todayCount,
    onTheRoad: todayCount,
    problems: todayCount,
    deliveredToday: todayCount,
    openStops: todayCount,
    maintenanceOverdue: todayCount,
    /** Each driver's stops for today: how many are done, out of how many. */
    drivers: z
      .array(
        z
          .object({ name: z.string(), done: z.number().int().nonnegative(), total: z.number().int().nonnegative() })
          .strict()
      )
      .optional(),
  })
  .strict()
export type DashboardToday = z.infer<typeof today>

export const dashboardContractSchema = z
  .object({
    role: z.enum([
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
    ]),
    dashboardRole: z.enum(['admin', 'dispatcher', 'maintenance', 'driver', 'viewer']),
    onboardingCompleted: z.boolean(),
    decisions: z.array(z.string().trim().min(1).max(160)).min(1).max(3),
    actions: z.array(action).max(3),
    sources: z.object({ vehicles: source, deliveries: sourceOf(TODAY_STOPS_LIMIT), maintenance: source }).strict(),
    today: today.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const roleMap = {
      OWNER: 'admin',
      ADMIN: 'admin',
      MANAGER: 'admin',
      DISPATCHER: 'dispatcher',
      DISPATCH: 'dispatcher',
      TECHNICIAN: 'maintenance',
      MAINTENANCE: 'maintenance',
      DRIVER: 'driver',
      VIEWER: 'viewer',
      MEMBER: 'viewer',
    } as const
    if (roleMap[value.role] !== value.dashboardRole)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dashboardRole'],
        message: 'Dashboard role does not match canonical role',
      })
    const viewer = value.dashboardRole === 'viewer'
    if (viewer !== (value.actions.length === 0))
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['actions'], message: 'Only viewers have no actions' })
  })
