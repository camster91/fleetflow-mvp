import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { getUserFromRequest, signToken } from '../../../lib/auth'
import { sessionCookie } from '../../../lib/authCookies'
import { prisma } from '../../../lib/prisma'
import { assertSameOrigin } from '../../../lib/apiAuth'
import { rateLimitMiddleware } from '../../../lib/rateLimit'
import { isAccountLocked, recordFailedAttempt } from '../../../lib/loginLockout'
import { isReviewEmail } from '../../../lib/reviewAccount'
import { hashPassword, passwordSchema, PASSWORD_MIN_LENGTH, verifyPassword } from '../../../lib/passwords'

const bodySchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema })

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  if (!assertSameOrigin(req, res)) return

  const session = await getUserFromRequest(req)
  if (!session) return res.status(401).json({ error: 'Unauthorized' })
  // Every reviewer shares this account, so none of them can lock the others out.
  if (isReviewEmail(session.user.email ?? ''))
    return res.status(403).json({ error: 'The sample account’s sign-in can’t be changed.' })
  if (!(await rateLimitMiddleware(req, res, 'loginEmail', `change:${session.user.id}`))) return

  const parsed = bodySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: `Use a new password between ${PASSWORD_MIN_LENGTH} and 128 characters.` })
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!user || isAccountLocked(user)) return res.status(423).json({ error: 'Too many tries. Wait 15 minutes.' })
  if (!(await verifyPassword(parsed.data.currentPassword, user.password))) {
    await recordFailedAttempt(prisma, user.id)
    return res.status(400).json({ error: 'Your current password is wrong.' })
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { password: await hashPassword(parsed.data.newPassword), tokenVersion: { increment: 1 } },
  })
  // Other devices are signed out; this one gets a fresh session.
  const token = await signToken({
    sub: updated.id,
    email: updated.email,
    name: updated.name,
    role: updated.role,
    tv: updated.tokenVersion,
  })
  res.setHeader('Set-Cookie', sessionCookie(token))
  return res.json({ success: true })
}
