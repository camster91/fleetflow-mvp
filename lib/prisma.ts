import { PrismaClient } from '@prisma/client'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { PrismaD1 } from '@prisma/adapter-d1'

/**
 * One client per request, never one for the whole Worker: Cloudflare stops a request that waits on work
 * another request started, so with a shared client the first page load could fail with a 500.
 * See https://opennext.js.org/cloudflare/howtos/db
 */
const clients = new WeakMap<object, PrismaClient>()

function getClient(): PrismaClient {
  const { ctx, env } = getCloudflareContext()
  let client = clients.get(ctx)
  if (!client) {
    const { DB } = env as unknown as { DB: ConstructorParameters<typeof PrismaD1>[0] }
    client = new PrismaClient({ adapter: new PrismaD1(DB), log: ['error'] })
    clients.set(ctx, client)
  }
  return client
}

// The D1 binding only exists while a request is running, so the client is created on first use.
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const current = getClient()
    const value = Reflect.get(current, prop, current)
    return typeof value === 'function' ? value.bind(current) : value
  },
})
