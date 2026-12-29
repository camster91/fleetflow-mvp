import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { assertSameOrigin, requireSession } from '../../../lib/apiAuth'
import { isPlatformOwner } from '../../../lib/billing'
import { checkRoutesKey, GoogleRoutesError } from '../../../lib/googleRoutes'
import { clearMapsKey, GOOGLE_MAPS_KEY, loadMapsKey, saveMapsKey } from '../../../lib/mapsSettings'
import { rateLimitMiddleware } from '../../../lib/rateLimit'

const schema = z.object({ apiKey: z.string().trim().max(200) }).strict()

/** The key is never sent back, only its last characters. */
const view = (key: string | null) => ({ keySet: Boolean(key), keyHint: key ? `…${key.slice(-4)}` : null })

/** The platform owner's Google Maps key. Saving one turns Best route on for every business. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!['GET', 'PUT', 'DELETE'].includes(req.method || '')) {
    res.setHeader('Allow', 'GET, PUT, DELETE')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  if (!assertSameOrigin(req, res)) return
  const session = await requireSession(req, res)
  if (!session) return
  if (!(await isPlatformOwner(session.user.id))) return res.status(403).json({ error: 'Forbidden' })
  if (!(await rateLimitMiddleware(req, res, 'admin', `maps-settings:${session.user.id}`))) return

  if (req.method === 'GET') return res.json(view(await loadMapsKey()))

  if (req.method === 'DELETE') {
    await clearMapsKey()
    return res.json(view(null))
  }

  const parsed = schema.safeParse(req.body ?? {})
  if (!parsed.success || !GOOGLE_MAPS_KEY.test(parsed.data.apiKey))
    return res
      .status(400)
      .json({ error: 'That doesn’t look like a Google Maps key. Copy the whole key and try again.' })
  try {
    await checkRoutesKey(parsed.data.apiKey)
  } catch (error) {
    const message = error instanceof GoogleRoutesError ? error.message : 'Google Maps could not be reached.'
    return res.status(400).json({ error: `Google said: ${message}` })
  }
  await saveMapsKey(parsed.data.apiKey, session.user.id)
  return res.json(view(parsed.data.apiKey))
}
