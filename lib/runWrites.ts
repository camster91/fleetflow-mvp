import type { PrismaClient } from '@prisma/client'
import { prisma } from './prisma'

/**
 * Run related writes one after another. D1 has no interactive transactions, so this does NOT roll
 * back: order the writes so that stopping part-way is safe to retry, and guard races with a unique
 * index or a conditional updateMany/deleteMany rather than a read followed by a write.
 */
export function runWrites<T>(writes: (db: PrismaClient) => Promise<T>): Promise<T> {
  return writes(prisma)
}
