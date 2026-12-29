let mockContext: { ctx: object; env: object }
const mockCreated: object[] = []

// Jest maps both Worker-only packages to this one stub.
jest.mock('../../test-support/worker', () => ({ getCloudflareContext: () => mockContext, PrismaD1: jest.fn() }))
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => {
    const client = { user: { client: mockCreated.length } }
    mockCreated.push(client)
    return client
  }),
}))

import { prisma } from '../../lib/prisma'

const inRequest = (ctx: object) => {
  mockContext = { ctx, env: { DB: {} } }
  return (prisma.user as unknown as { client: number }).client
}

it('uses one database client within a request and never shares it with another request', () => {
  const first = {}
  const second = {}
  expect(inRequest(first)).toBe(0)
  expect(inRequest(first)).toBe(0)
  expect(inRequest(second)).toBe(1)
  expect(inRequest(first)).toBe(0)
  expect(mockCreated).toHaveLength(2)
})
