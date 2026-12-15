import type { NextApiRequest, NextApiResponse } from 'next'
import { assertSameOrigin, requireSession } from '../../../lib/apiAuth'
import { oauthHelpers } from '../../../lib/oauthApproval'

/** Lists the AI apps this person has connected, and disconnects one. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' })
  const session = await requireSession(req, res)
  if (!session) return
  res.setHeader('Cache-Control', 'private, no-store')

  const helpers = oauthHelpers()
  if (!helpers) return res.status(503).json({ error: 'Connecting AI apps is not available right now.' })
  const userId = session.user.id

  if (req.method === 'DELETE') {
    if (!assertSameOrigin(req, res)) return
    const grantId = typeof req.body?.id === 'string' ? req.body.id : ''
    if (!grantId) return res.status(400).json({ error: 'id is required' })
    // revokeGrant only removes grants that belong to this user.
    await helpers.revokeGrant(grantId, userId)
    return res.json({ ok: true })
  }

  const connections: Array<{ id: string; name: string; connectedAt: string }> = []
  let cursor: string | undefined
  do {
    const page = await helpers.listUserGrants(userId, { cursor, limit: 100 })
    for (const grant of page.items) {
      connections.push({
        id: grant.id,
        name: typeof grant.metadata?.clientName === 'string' ? grant.metadata.clientName : 'An AI app',
        connectedAt: new Date(grant.createdAt * 1000).toISOString(),
      })
    }
    cursor = page.cursor
  } while (cursor && connections.length < 500)

  connections.sort((a, b) => b.connectedAt.localeCompare(a.connectedAt))
  return res.json({ connections })
}
