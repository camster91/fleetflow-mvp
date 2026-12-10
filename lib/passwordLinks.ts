import { prisma } from './prisma'
import { generateSecureToken, hashToken } from './tokens'

/**
 * One-time links that let someone choose a password, shared by hand because the app sends no email.
 * Only a hash is stored. `id` says what the link is for:
 *   setup                    create the first administrator (made by scripts/account-link.mjs)
 *   invite:<teamMemberId>    choose a first password and join the team
 *   reset:<userId>:<teamId>  replace a password, made by that team's owner or admin
 *   reset:<userId>           replace a password, made by scripts/account-link.mjs
 */
export async function createPasswordLink(id: string, ttlMs: number): Promise<string> {
  const token = generateSecureToken(32)
  await prisma.verificationToken.deleteMany({ where: { identifier: id } })
  await prisma.verificationToken.create({
    data: { identifier: id, token: hashToken(token), expires: new Date(Date.now() + ttlMs) },
  })
  // After the # so the token never reaches server logs or other sites.
  return `/set-password#${token}`
}

export async function findPasswordLink(token: string): Promise<string | null> {
  const row = await prisma.verificationToken.findFirst({
    where: { token: hashToken(token), expires: { gte: new Date() } },
  })
  return row?.identifier ?? null
}

/** True for only one caller, so a link works once. */
export async function consumePasswordLink(id: string, token: string): Promise<boolean> {
  const { count } = await prisma.verificationToken.deleteMany({
    where: { identifier: id, token: hashToken(token), expires: { gte: new Date() } },
  })
  return count === 1
}

/**
 * Whether a team's admins may set this person's password. Only when the account belongs to that team
 * alone; otherwise one team could take over an account that reaches another team's data.
 */
export async function teamControlsAccount(userId: string, teamId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } })
  if (!user || user.role === 'admin') return false
  const [owned, here, elsewhere] = await Promise.all([
    prisma.team.count({ where: { ownerId: userId } }),
    prisma.teamMember.count({ where: { userId, teamId, status: { in: ['PENDING', 'ACCEPTED'] } } }),
    prisma.teamMember.count({
      where: { userId, teamId: { not: teamId }, status: { in: ['PENDING', 'ACCEPTED'] } },
    }),
  ])
  return owned === 0 && here > 0 && elsewhere === 0
}

/** The link to hand to someone invited to a team. */
export async function createInviteLink(
  member: { id: string; userId: string | null; teamId: string },
  ttlMs: number
): Promise<string> {
  const user = member.userId
    ? await prisma.user.findUnique({ where: { id: member.userId }, select: { password: true } })
    : null
  if (user && !user.password && (await teamControlsAccount(member.userId!, member.teamId))) {
    return createPasswordLink(`invite:${member.id}`, ttlMs)
  }
  return `/accept-invite/${member.id}`
}
