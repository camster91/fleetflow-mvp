import { prisma } from '@/lib/prisma'

// Route tests mock prisma.$transaction to supply the `tx` client, so run the writes through it.
export const runWrites = <T>(writes: (db: never) => Promise<T>): Promise<T> =>
  (prisma.$transaction as unknown as (fn: typeof writes) => Promise<T>)(writes)
