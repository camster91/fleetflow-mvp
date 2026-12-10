import { readFileSync } from 'fs'
import { join } from 'path'
import { movePersonalWorkspaceIntoTeam } from '@/lib/teamWorkspace'

function fakeTx() {
  const calls: Array<{ model: string; args: { where: object; data: object } }> = []
  const tx = new Proxy(
    {},
    {
      get: (_target, model: string) => ({
        updateMany: jest.fn(async (args: { where: object; data: object }) => {
          calls.push({ model, args })
          return { count: 1 }
        }),
      }),
    }
  )
  return { tx, calls }
}

test('moves every personal-workspace record into the new team', async () => {
  const { tx, calls } = fakeTx()
  const moved = await movePersonalWorkspaceIntoTeam(tx as never, 'u1', 't1')
  const byModel = Object.fromEntries(calls.map((call) => [call.model, call.args]))

  for (const model of ['vehicle', 'delivery', 'maintenanceTask', 'client']) {
    expect(byModel[model]).toEqual({ where: { ownerId: 'u1', teamId: null }, data: { teamId: 't1' } })
  }
  expect(Object.keys(moved)).toHaveLength(calls.length)
})

test('covers every model that has an owner and a team', () => {
  const schema = readFileSync(join(process.cwd(), 'prisma/schema.prisma'), 'utf8')
  const owned = [...schema.matchAll(/model (\w+) \{([^}]*)\}/g)]
    .filter(([, , body]) => /\bownerId\b/.test(body) && /\bteamId\b/.test(body))
    .map(([, name]) => name[0].toLowerCase() + name.slice(1))
  const { tx, calls } = fakeTx()
  return movePersonalWorkspaceIntoTeam(tx as never, 'u1', 't1').then(() => {
    expect(calls.map((call) => call.model).sort()).toEqual(owned.sort())
  })
})
