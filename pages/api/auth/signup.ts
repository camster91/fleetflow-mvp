import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { prisma } from '../../../lib/prisma'
import { runWrites } from '../../../lib/runWrites'
import { signToken } from '../../../lib/auth'
import { assertSameOrigin } from '../../../lib/apiAuth'
import { establishSessionCookies } from '../../../lib/authCookies'
import { getClientIP, rateLimitMiddleware } from '../../../lib/rateLimit'
import { hashPassword, passwordSchema, PASSWORD_MIN_LENGTH } from '../../../lib/passwords'
import { newTrial } from '../../../lib/billing'
import { isReviewEmail } from '../../../lib/reviewAccount'

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: passwordSchema,
  // Same limits as /api/team/create.
  company: z.string().trim().min(2).max(80),
})

const FIELD_ERRORS: Record<string, string> = {
  name: 'Enter your name.',
  email: 'Enter a valid email address.',
  company: 'Business name must be 2 to 80 characters.',
}
const fieldError = (field: string) =>
  field === 'password'
    ? `Use a password between ${PASSWORD_MIN_LENGTH} and 128 characters.`
    : (FIELD_ERRORS[field] ?? 'Check the form and try again.')

const EMAIL_TAKEN = {
  error: 'This email already has an account. Sign in, or ask your team for your link.',
  field: 'email',
}

/**
 * Self sign-up for a new business: makes the account and its team workspace, with the new person as
 * owner, and signs them in. No email is sent. Teammates are added afterwards from the Team page.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  if (!assertSameOrigin(req, res)) return

  const parsed = schema.safeParse(req.body ?? {})
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? '')
    return res.status(400).json({ error: fieldError(field), field })
  }
  if (!(await rateLimitMiddleware(req, res, 'register', getClientIP(req)))) return
  const { name, email, password, company } = parsed.data
  if (isReviewEmail(email)) return res.status(400).json({ error: fieldError('email'), field: 'email' })

  // An invited teammate already has an account row (with no password yet); sign-up never takes one over.
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return res.status(409).json(EMAIL_TAKEN)
  }
  const hash = await hashPassword(password)

  let user: { id: string; email: string; name: string | null; role: string; tokenVersion: number }
  try {
    user = await prisma.user.create({
      data: { email, name, password: hash, company, lastLoginAt: new Date() },
      select: { id: true, email: true, name: true, role: true, tokenVersion: true },
    })
  } catch (error) {
    // The unique email index settles two sign-ups racing for the same address.
    if ((error as { code?: string }).code === 'P2002') return res.status(409).json(EMAIL_TAKEN)
    console.error('Sign-up failed')
    return res.status(500).json({ error: 'Your account could not be created. Please try again.' })
  }

  const ownerId = user.id
  // D1 does not roll back, so the account comes first. If this stops partway the person is still
  // signed in and can make their team from the Team page, as anyone without a team can.
  try {
    await runWrites(async (db) => {
      const team = await db.team.create({ data: { name: company, ownerId }, select: { id: true } })
      await db.auditLog.create({
        data: {
          userId: ownerId,
          teamId: team.id,
          userName: name,
          userRole: 'OWNER',
          action: 'created',
          entityType: 'team',
          entityId: team.id,
          entityName: company,
          description: `Signed up and created team workspace ${company}`,
        },
      })
      // The 14-day free trial starts now. If this write is missed, it starts the first time billing looks.
      await db.subscription.create({ data: newTrial(ownerId) })
    })
  } catch {
    console.error('Sign-up team creation failed')
  }

  // The new team is the person's only workspace, so it is selected without a team cookie.
  const token = await signToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tv: user.tokenVersion ?? 0,
  })
  res.setHeader('Set-Cookie', establishSessionCookies(token))
  return res.status(201).json({ user: { id: user.id, email: user.email, name: user.name } })
}
