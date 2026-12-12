/**
 * Shared API authorization helpers for owner-scoped resources and CSRF checks.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getServerSession, authOptions, type Session } from './auth'
import { prisma } from './prisma'
import { canManageTeam, normalizeTeamRole } from './permissions'
import type { TeamRole } from '../types'
import { parse as parseCookie } from 'cookie'

export type AuthedSession = Session & { user: Session['user'] & { id: string } }

export class TenantContextError extends Error {
  constructor(
    public code: 'TENANT_SELECTION_REQUIRED' | 'TENANT_FORBIDDEN',
    message: string
  ) {
    super(message)
    this.name = 'TenantContextError'
  }
}

export interface TenantContext {
  ownerId: string
  teamId: string | null
  role: TeamRole
  resourceWhere: { ownerId: string; teamId: null } | { teamId: string }
  auditWhere: { userId: string; teamId: null } | { teamId: string }
}

/**
 * Resolve the tenant selected by the authenticated user.
 *
 * Personal rows have a null teamId and remain isolated from team workspaces.
 * Team requests scope reads and writes strictly to the selected teamId. Legacy
 * personal records must be migrated explicitly instead of being merged into a
 * team query. Users with multiple teams must select one explicitly.
 */
export async function resolveTenantContext(userId: string, selectedTeamId?: string): Promise<TenantContext> {
  const teams = await prisma.team.findMany({
    where: {
      OR: [{ ownerId: userId }, { members: { some: { userId, status: 'ACCEPTED' } } }],
    },
    select: {
      id: true,
      ownerId: true,
      members: {
        where: { userId, status: 'ACCEPTED' },
        select: { role: true },
      },
    },
  })

  if (teams.length === 0) {
    if (selectedTeamId) {
      throw new TenantContextError('TENANT_FORBIDDEN', 'Workspace access denied')
    }
    return {
      ownerId: userId,
      teamId: null,
      role: 'OWNER',
      resourceWhere: { ownerId: userId, teamId: null },
      auditWhere: { userId, teamId: null },
    }
  }

  const team = selectedTeamId
    ? teams.find((candidate) => candidate.id === selectedTeamId)
    : teams.length === 1
      ? teams[0]
      : null

  if (selectedTeamId && !team) {
    throw new TenantContextError('TENANT_FORBIDDEN', 'Workspace access denied')
  }
  if (!team) {
    throw new TenantContextError('TENANT_SELECTION_REQUIRED', 'Select a workspace before accessing business data')
  }

  // Older role values are read as one of the three current roles (lib/permissions).
  const membershipRole = normalizeTeamRole(team.members[0]?.role)
  const role = team.ownerId === userId ? 'OWNER' : membershipRole === 'OWNER' ? undefined : membershipRole
  if (!role) {
    throw new TenantContextError('TENANT_FORBIDDEN', 'Workspace access denied')
  }

  return {
    ownerId: team.ownerId,
    teamId: team.id,
    role,
    resourceWhere: { teamId: team.id },
    auditWhere: { teamId: team.id },
  }
}

/** Authenticate and resolve the request's selected workspace in one step. */
export async function requireTenantContext(
  req: NextApiRequest,
  res: NextApiResponse
): Promise<{ session: AuthedSession; tenant: TenantContext } | null> {
  const session = await requireSession(req, res)
  if (!session) return null

  const requested = req.headers['x-team-id']
  const headerTeamId = Array.isArray(requested) ? requested[0] : requested
  const selectedTeamId = headerTeamId || parseCookie(req.headers.cookie || '').fleetflow_team
  try {
    const tenant = await resolveTenantContext(session.user.id, selectedTeamId)
    return { session, tenant }
  } catch (error) {
    if (error instanceof TenantContextError) {
      const status = error.code === 'TENANT_SELECTION_REQUIRED' ? 409 : 403
      res.status(status).json({ error: error.message, code: error.code })
      return null
    }
    throw error
  }
}

/** Require an authenticated session; returns null after writing 401. */
export async function requireSession(req: NextApiRequest, res: NextApiResponse): Promise<AuthedSession | null> {
  const session = await getServerSession(req, res, authOptions)
  if (!session?.user?.id) {
    res.status(401).json({ error: 'Unauthorized' })
    return null
  }
  return session as AuthedSession
}

/**
 * Reject cross-site mutating requests that rely on cookie auth.
 * Allows missing Origin/Referer for same-site navigations and non-browser clients
 * only in development; in production require a matching Origin or Referer.
 */
export function assertSameOrigin(req: NextApiRequest, res: NextApiResponse): boolean {
  const method = (req.method || 'GET').toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true

  const host = req.headers.host
  if (!host) {
    res.status(400).json({ error: 'Missing host' })
    return false
  }

  const origin = req.headers.origin
  const referer = req.headers.referer

  const allowedHosts = new Set<string>([host])
  const appUrl = process.env.NEXTAUTH_URL || process.env.APP_URL
  if (appUrl) {
    try {
      allowedHosts.add(new URL(appUrl).host)
    } catch {
      /* ignore invalid URL */
    }
  }

  const matchesHost = (value: string | undefined): boolean => {
    if (!value) return false
    try {
      return allowedHosts.has(new URL(value).host)
    } catch {
      return false
    }
  }

  if (origin) {
    if (!matchesHost(origin)) {
      res.status(403).json({ error: 'Forbidden origin' })
      return false
    }
    return true
  }

  if (referer) {
    if (!matchesHost(referer)) {
      res.status(403).json({ error: 'Forbidden origin' })
      return false
    }
    return true
  }

  // No Origin/Referer: allow only outside production (curl, server-to-server tests)
  if (process.env.NODE_ENV !== 'production') return true

  res.status(403).json({ error: 'Forbidden origin' })
  return false
}

/** Invite expiry window (matches invite-details UI). */
export const TEAM_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function isTeamInviteExpired(invitedAt: Date): boolean {
  return Date.now() - new Date(invitedAt).getTime() > TEAM_INVITE_TTL_MS
}

/**
 * Resolve whether the current user may manage a team member record
 * (owner of team, or ACCEPTED ADMIN/OWNER membership).
 */
export async function getTeamMemberManageContext(userId: string, memberId: string) {
  const member = await prisma.teamMember.findUnique({
    where: { id: memberId },
    include: { team: true },
  })
  if (!member) return null

  const isOwner = member.team.ownerId === userId
  const userMembership = await prisma.teamMember.findFirst({
    where: { teamId: member.teamId, userId, status: 'ACCEPTED' },
  })
  const membershipRole = normalizeTeamRole(userMembership?.role)
  const role = isOwner ? 'OWNER' : membershipRole === 'OWNER' ? undefined : membershipRole
  const canManage = !!role && canManageTeam(role)

  return { member, isOwner, userMembership, canManage }
}
