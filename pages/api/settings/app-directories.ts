import type { NextApiRequest, NextApiResponse } from 'next'
import { assertSameOrigin, requireSession } from '../../../lib/apiAuth'
import { rateLimitMiddleware } from '../../../lib/rateLimit'
import { isPlatformOwner } from '../../../lib/billing'
import { loadOpenAiDomainCode, OPENAI_DOMAIN_CODE, saveOpenAiDomainCode } from '../../../lib/openAiDomain'
import { makeReviewAccount, removeReviewAccount, REVIEW_EMAIL, reviewAccountExpiry } from '../../../lib/reviewAccount'

async function view() {
  const expiresAt = await reviewAccountExpiry()
  return {
    reviewer: expiresAt ? { email: REVIEW_EMAIL, expiresAt: expiresAt.toISOString() } : null,
    openAiCode: (await loadOpenAiDomainCode()) ?? '',
  }
}

/**
 * For the platform owner, to get Stopline listed in Claude's and ChatGPT's directories:
 * POST makes the reviewers' sample account, DELETE turns it off, PUT saves OpenAI's domain code.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method || '')) {
    res.setHeader('Allow', 'GET, POST, PUT, DELETE')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  if (!assertSameOrigin(req, res)) return
  const session = await requireSession(req, res)
  if (!session) return
  if (!(await isPlatformOwner(session.user.id))) return res.status(403).json({ error: 'Forbidden' })
  if (!(await rateLimitMiddleware(req, res, 'admin', `app-directories:${session.user.id}`))) return

  if (req.method === 'POST') {
    const { password } = await makeReviewAccount(session.user.id)
    // The only time the password is ever sent.
    return res.status(201).json({ ...(await view()), password })
  }
  if (req.method === 'DELETE') await removeReviewAccount()
  if (req.method === 'PUT') {
    const code = typeof req.body?.openAiCode === 'string' ? req.body.openAiCode.trim() : null
    if (code === null || (code && !OPENAI_DOMAIN_CODE.test(code))) {
      return res.status(400).json({ error: 'Paste the code exactly as OpenAI shows it.' })
    }
    await saveOpenAiDomainCode(code, session.user.id)
  }
  return res.json(await view())
}
