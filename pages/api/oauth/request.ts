import type { NextApiRequest, NextApiResponse } from 'next'
import { requireSession } from '../../../lib/apiAuth'
import { prisma } from '../../../lib/prisma'
import { normalizeTeamRole } from '../../../lib/permissions'
import { applyHeaders, connectionError, oauthHelpers, providerRequest } from '../../../lib/oauthApproval'

/**
 * Starts the approval page for an AI-app connection: which app is asking, where access goes,
 * which workspaces to offer, and a one-time handle for the Connect or Cancel button.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const session = await requireSession(req, res)
  if (!session) return
  res.setHeader('Cache-Control', 'private, no-store')

  const helpers = oauthHelpers()
  if (!helpers) return res.status(503).json({ error: 'Connecting AI apps is not available right now.' })

  const search = typeof req.query.q === 'string' ? req.query.q : ''
  let details, consent
  try {
    const authRequest = await helpers.parseAuthRequest(providerRequest(req, search))
    details = await helpers.describeConsent(authRequest)
    consent = await helpers.beginConsent(authRequest)
  } catch (error) {
    const known = connectionError(error)
    if (!known) throw error
    return res.status(400).json({ error: known.message, redirectTo: known.redirectTo })
  }
  applyHeaders(res, consent.headers)

  const userId = session.user.id
  const teams = await prisma.team.findMany({
    where: { OR: [{ ownerId: userId }, { members: { some: { userId, status: 'ACCEPTED' } } }] },
    select: {
      id: true,
      name: true,
      ownerId: true,
      members: { where: { userId, status: 'ACCEPTED' }, select: { role: true } },
    },
    orderBy: { createdAt: 'asc' },
  })

  return res.json({
    handle: consent.handle,
    clientName: details.clientName.slice(0, 80) || 'An AI app',
    clientDomain: details.clientDomain ?? null,
    redirectHost: details.redirectHost,
    redirectIsLoopback: details.redirectIsLoopback,
    workspaces: teams.map((team: (typeof teams)[number]) => ({
      id: team.id,
      name: team.name,
      role: team.ownerId === userId ? 'OWNER' : (normalizeTeamRole(team.members[0]?.role) ?? team.members[0]?.role),
    })),
  })
}
