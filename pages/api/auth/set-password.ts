import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { syncDriverCount } from '../../../lib/billing'
import { prisma } from '../../../lib/prisma'
import { runWrites } from '../../../lib/runWrites'
import { assertSameOrigin, isTeamInviteExpired } from '../../../lib/apiAuth'
import { getClientIP, rateLimitMiddleware } from '../../../lib/rateLimit'
import { hashPassword, passwordSchema, PASSWORD_MIN_LENGTH } from '../../../lib/passwords'
import { consumePasswordLink, findPasswordLink, teamControlsAccount } from '../../../lib/passwordLinks'

type Link =
  | { kind: 'setup' }
  | { kind: 'invite'; userId: string; email: string; memberId: string; teamName: string }
  | { kind: 'reset'; userId: string; email: string }

/** What a link is for, or null when it no longer applies. */
async function resolveLink(id: string): Promise<Link | null> {
  const [kind, subject, teamId] = id.split(':')
  if (kind === 'setup') return (await prisma.user.count()) === 0 ? { kind } : null

  if (kind === 'invite') {
    const member = await prisma.teamMember.findUnique({
      where: { id: subject },
      include: { team: { select: { name: true } }, user: { select: { id: true, email: true, password: true } } },
    })
    if (!member?.user || member.user.password || member.status !== 'PENDING') return null
    if (isTeamInviteExpired(member.invitedAt) || !(await teamControlsAccount(member.user.id, member.teamId)))
      return null
    return { kind, userId: member.user.id, email: member.user.email, memberId: member.id, teamName: member.team.name }
  }

  if (kind === 'reset') {
    const user = await prisma.user.findUnique({ where: { id: subject }, select: { id: true, email: true } })
    if (!user || (teamId && !(await teamControlsAccount(user.id, teamId)))) return null
    return { kind, userId: user.id, email: user.email }
  }
  return null
}

const bodySchema = z.object({
  token: z.string().min(1).max(200),
  password: passwordSchema.optional(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  name: z.string().trim().max(100).optional(),
})

/** Without a password this only describes the link; with one it uses the link up. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  if (!assertSameOrigin(req, res)) return
  if (!(await rateLimitMiddleware(req, res, 'api', `set-password:${getClientIP(req)}`))) return

  const parsed = bodySchema.safeParse(req.body)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    return res.status(400).json({
      error:
        field === 'password'
          ? `Use a password between ${PASSWORD_MIN_LENGTH} and 128 characters.`
          : field === 'email'
            ? 'Enter a valid email address.'
            : 'Check the form and try again.',
    })
  }
  const { token, password, email, name } = parsed.data

  const id = await findPasswordLink(token)
  const link = id ? await resolveLink(id) : null
  if (!id || !link) {
    return res.status(410).json({ error: 'This link has expired or was already used. Ask for a new one.' })
  }

  if (!password) {
    return res.json({
      kind: link.kind,
      email: link.kind === 'setup' ? null : link.email,
      teamName: link.kind === 'invite' ? link.teamName : null,
    })
  }
  if (link.kind === 'setup' && !email) return res.status(400).json({ error: 'Enter your email address.' })

  const hash = await hashPassword(password)
  if (!(await consumePasswordLink(id, token))) {
    return res.status(410).json({ error: 'This link has expired or was already used. Ask for a new one.' })
  }

  if (link.kind === 'setup') {
    await prisma.user.create({
      data: { email: email!, name: name || 'Admin', password: hash, role: 'admin', onboardingCompleted: true },
    })
    return res.json({ email: email! })
  }

  await runWrites(async (db) => {
    await db.user.update({
      where: { id: link.userId },
      data: {
        password: hash,
        ...(link.kind === 'invite' && name ? { name } : {}),
        failedLoginAttempts: 0,
        lockedUntil: null,
        // Signs out every device that used the old password.
        tokenVersion: { increment: 1 },
      },
    })
    if (link.kind === 'invite') {
      await db.teamMember.updateMany({
        where: { id: link.memberId, status: 'PENDING' },
        data: { status: 'ACCEPTED', joinedAt: new Date() },
      })
    }
  })
  if (link.kind === 'invite') {
    const joined = await prisma.teamMember.findUnique({
      where: { id: link.memberId },
      select: { team: { select: { ownerId: true } } },
    })
    if (joined) await syncDriverCount(joined.team.ownerId)
  }
  return res.json({ email: link.email })
}
