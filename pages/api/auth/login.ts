import type { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '../../../lib/prisma'
import { signToken } from '../../../lib/auth'
import { rateLimitMiddleware, getClientIP } from '../../../lib/rateLimit'
import { assertSameOrigin } from '../../../lib/apiAuth'
import { beginTwoFactorCookies, establishSessionCookies } from '../../../lib/authCookies'
import { isAccountLocked, notLockedWhere, recordFailedAttempt } from '../../../lib/loginLockout'
import { verifyPassword } from '../../../lib/passwords'
import { isReviewEmail, reviewAccountExpiry } from '../../../lib/reviewAccount'

// One response for an unknown email, a wrong password and a locked account, so the endpoint never
// reveals whether an account exists or is locked.
const INVALID_LOGIN = {
  error: 'Wrong email or password. After several wrong tries, sign-in pauses for 15 minutes.',
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  if (!assertSameOrigin(req, res)) return

  if (!(await rateLimitMiddleware(req, res, 'login', getClientIP(req)))) return

  const { email, password } = req.body ?? {}
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password || password.length > 128) {
    return res.status(400).json({ error: 'Enter your email and password' })
  }
  const normalizedEmail = email.toLowerCase().trim()
  if (!(await rateLimitMiddleware(req, res, 'loginEmail', normalizedEmail))) return

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } })
  const passwordMatches = await verifyPassword(password, user?.password)
  if (!user || isAccountLocked(user)) return res.status(401).json(INVALID_LOGIN)
  if (!passwordMatches) {
    await recordFailedAttempt(prisma, user.id)
    return res.status(401).json(INVALID_LOGIN)
  }
  if (isReviewEmail(normalizedEmail) && !(await reviewAccountExpiry())) return res.status(401).json(INVALID_LOGIN)

  // With 2FA, sign-in completes (and the failure counter resets) only in /api/auth/2fa/validate, so a
  // correct password cannot reset the count of wrong 2FA codes.
  if (user.twoFactorEnabled && user.twoFactorSecret) {
    const challenge = await signToken(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        purpose: 'two-factor',
        tv: user.tokenVersion ?? 0,
      },
      '5m'
    )
    res.setHeader('Set-Cookie', beginTwoFactorCookies(challenge))
    return res.json({ requiresTwoFactor: true })
  }

  // A lock set by a concurrent wrong guess must win.
  const signedIn = await prisma.user.updateMany({
    where: { id: user.id, ...notLockedWhere() },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
  })
  if (signedIn.count !== 1) return res.status(401).json(INVALID_LOGIN)

  const token = await signToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tv: user.tokenVersion ?? 0,
  })
  res.setHeader('Set-Cookie', establishSessionCookies(token))
  return res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } })
}
