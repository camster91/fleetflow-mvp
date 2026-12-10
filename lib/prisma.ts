import { PrismaClient } from '@prisma/client'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { PrismaD1 } from '@prisma/adapter-d1'

let client: PrismaClient | undefined

function getClient(): PrismaClient {
  if (!client) {
    const { DB } = getCloudflareContext().env as unknown as { DB: ConstructorParameters<typeof PrismaD1>[0] }
    client = new PrismaClient({ adapter: new PrismaD1(DB), log: ['error'] })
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
