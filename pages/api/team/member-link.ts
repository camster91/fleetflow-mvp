import type { NextApiRequest, NextApiResponse } from 'next'
import { getServerSession } from '../../../lib/auth'
import { prisma } from '../../../lib/prisma'
import { assertSameOrigin, TEAM_INVITE_TTL_MS } from '../../../lib/apiAuth'
import { createInviteLink, createPasswordLink, teamControlsAccount } from '../../../lib/passwordLinks'

const RESET_TTL_MS = 24 * 60 * 60 * 1000

/** Makes a link to hand to a team member: an invitation while pending, otherwise a password reset. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const session = await getServerSession(req, res)
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' })
  if (!assertSameOrigin(req, res)) return
  res.setHeader('Cache-Control', 'private, no-store')

  const { memberId, inviteOnly } = req.body ?? {}
  if (!memberId || typeof memberId !== 'string') return res.status(400).json({ error: 'memberId required' })

  const member = await prisma.teamMember.findUnique({
    where: { id: memberId },
    include: { team: { select: { ownerId: true } }, user: { select: { email: true } } },
  })
  if (!member) return res.status(404).json({ error: 'Team member not found' })

  const isOwner = member.team.ownerId === session.user.id
  const isAdmin =
    !isOwner &&
    (await prisma.teamMember.findFirst({
      where: { userId: session.user.id, teamId: member.teamId, status: 'ACCEPTED', role: 'ADMIN' },
    }))
  // Admins are peers: only the owner may hold a link into an admin's account.
  if (!isOwner && (!isAdmin || member.role === 'ADMIN')) return res.status(403).json({ error: 'Forbidden' })

  const email = member.inviteeEmail || member.user?.email || ''
  if (member.status === 'PENDING') {
    await prisma.teamMember.update({ where: { id: member.id }, data: { invitedAt: new Date() } })
    return res.json({ kind: 'invite', email, path: await createInviteLink(member, TEAM_INVITE_TTL_MS) })
  }
  // AI apps can fetch an invite, but a link that resets someone's password is only made on the Team page.
  if (inviteOnly) {
    return res.status(400).json({ error: 'They have already joined. Make a password reset link on the Team page.' })
  }
  if (member.status !== 'ACCEPTED' || !member.userId) {
    return res.status(400).json({ error: 'This person is not on the team' })
  }
  if (!(await teamControlsAccount(member.userId, member.teamId))) {
    return res
      .status(403)
      .json({ error: 'This person also uses Stopline outside your team, so only they can change their password.' })
  }
  const path = await createPasswordLink(`reset:${member.userId}:${member.teamId}`, RESET_TTL_MS)
  return res.json({ kind: 'reset', email, path })
}
