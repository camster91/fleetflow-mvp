import type { Prisma } from '@prisma/client'

type Tx = Pick<Prisma.TransactionClient, 'vehicle' | 'delivery' | 'maintenanceTask' | 'client'>

/**
 * Business models that belong to a workspace through ownerId + teamId. A personal-workspace row has
 * teamId null.
 */
const OWNED_MODELS = ['vehicle', 'delivery', 'maintenanceTask', 'client'] as const

type UpdateManyDelegate = { updateMany: (args: { where: object; data: object }) => Promise<{ count: number }> }

/**
 * Move everything in a user's personal workspace into their new, empty team workspace. A user's
 * personal workspace is only reachable while they belong to no team (lib/apiAuth.ts
 * resolveTenantContext), so creating a team without this would hide their records. Safe to run twice.
 */
export async function movePersonalWorkspaceIntoTeam(tx: Tx, ownerId: string, teamId: string) {
  const moved: Record<string, number> = {}
  const client = tx as unknown as Record<string, UpdateManyDelegate>
  for (const model of OWNED_MODELS) {
    moved[model] = (await client[model].updateMany({ where: { ownerId, teamId: null }, data: { teamId } })).count
  }
  return moved
}
