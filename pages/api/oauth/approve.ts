import type { NextApiRequest, NextApiResponse } from 'next'
import { assertSameOrigin, requireSession, resolveTenantContext, TenantContextError } from '../../../lib/apiAuth'
import { prisma } from '../../../lib/prisma'
import { applyHeaders, connectionError, oauthHelpers, providerRequest } from '../../../lib/oauthApproval'
import type { ConnectionProps } from '../../../mcp/bridge'

/**
 * The person clicked Connect (approve: true) or Cancel on the approval page. Returns where to
 * send the browser next: back to the AI app, with access or with access_denied.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const session = await requireSession(req, res)
  if (!session) return
  if (!assertSameOrigin(req, res)) return
  res.setHeader('Cache-Control', 'private, no-store')

  const helpers = oauthHelpers()
  if (!helpers) return res.status(503).json({ error: 'Connecting AI apps is not available right now.' })

  const search = typeof req.body?.q === 'string' ? req.body.q : ''
  const handle = typeof req.body?.handle === 'string' ? req.body.handle : ''
  const teamId = typeof req.body?.teamId === 'string' && req.body.teamId ? req.body.teamId : null
  const approve = req.body?.approve === true
  const userId = session.user.id

  try {
    if (!approve) {
      const denied = await helpers.denyConsent(providerRequest(req, search, 'POST'), handle)
      applyHeaders(res, denied.headers)
      return res.json({ redirectTo: denied.redirectTo })
    }

    if (teamId) {
      try {
        await resolveTenantContext(userId, teamId)
      } catch (error) {
        if (error instanceof TenantContextError)
          return res.status(403).json({ error: 'You are not in that workspace.' })
        throw error
      }
    }
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { tokenVersion: true } })
    if (!user) return res.status(401).json({ error: 'Unauthorized' })

    const approved = await helpers.approveConsent(providerRequest(req, search, 'POST'), handle)
    const client = await helpers.lookupClient(approved.request.clientId)
    const props: ConnectionProps = { userId, teamId, tokenVersion: user.tokenVersion ?? 0, approvedAt: Date.now() }
    const { redirectTo } = await helpers.completeAuthorization({
      request: approved.request,
      userId,
      metadata: { clientName: (client?.clientName || 'An AI app').slice(0, 80), teamId },
      scope: approved.request.scope,
      props,
    })
    applyHeaders(res, approved.headers)
    return res.json({ redirectTo })
  } catch (error) {
    const known = connectionError(error)
    if (!known) throw error
    return res.status(400).json({ error: known.message, redirectTo: known.redirectTo })
  }
}
