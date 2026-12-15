import { jwtVerify } from 'jose'
import { handleMcp } from '../../mcp/server'
import type { BridgeEnv, ConnectionProps } from '../../mcp/bridge'

const SECRET = 'x'.repeat(40)

function fakeEnv(user: Record<string, unknown> | null): BridgeEnv {
  return {
    JWT_SECRET: SECRET,
    DB: {
      prepare: () => ({ bind: () => ({ first: async <T>() => user as T | null }) }),
    },
  }
}

const props: ConnectionProps = { userId: 'u1', teamId: 't1', tokenVersion: 2, approvedAt: Date.now() - 1000 }
const user = { email: 'sam@example.com', name: 'Sam', role: 'fleet_manager', tokenVersion: 2, passwordChangedAt: null }

async function rpc(
  env: BridgeEnv,
  appFetch: (r: Request) => Promise<Response>,
  method: string,
  params: unknown,
  p = props
) {
  const request = new Request('https://stopline.app/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const response = await handleMcp(request, env, appFetch, p)
  return response.json()
}

describe('MCP server', () => {
  it('lists every tool with a workspaceId option', async () => {
    const body = await rpc(fakeEnv(user), jest.fn(), 'tools/list', {})
    const names = body.result.tools.map((t: { name: string }) => t.name)
    expect(names).toEqual(
      expect.arrayContaining(['get_dashboard', 'create_delivery', 'delete_vehicle', 'invite_team_members'])
    )
    const create = body.result.tools.find((t: { name: string }) => t.name === 'create_delivery')
    expect(create.inputSchema.properties).toHaveProperty('workspaceId')
    const del = body.result.tools.find((t: { name: string }) => t.name === 'delete_vehicle')
    expect(del.annotations.destructiveHint).toBe(true)
  })

  it('calls the app as the connected person, in their workspace', async () => {
    const seen: Request[] = []
    const appFetch = jest.fn(async (r: Request) => {
      seen.push(r)
      return new Response(JSON.stringify({ id: 'd1', customer: 'Acme' }), { status: 201 })
    })
    const body = await rpc(fakeEnv(user), appFetch, 'tools/call', {
      name: 'create_delivery',
      arguments: { customer: 'Acme', address: '1 Main St' },
    })
    expect(body.result.isError).toBe(false)
    expect(body.result.content[0].text).toContain('Acme')

    const request = seen[0]
    expect(request.method).toBe('POST')
    expect(new URL(request.url).pathname).toBe('/api/deliveries')
    expect(request.headers.get('x-team-id')).toBe('t1')
    expect(request.headers.get('origin')).toBe('https://stopline.app')
    expect(request.headers.get('idempotency-key')).toMatch(/^mcp-/)
    expect(await request.json()).toEqual({ customer: 'Acme', address: '1 Main St' })

    const token = /token=([^;]+)/.exec(request.headers.get('cookie') || '')![1]
    const { payload } = await jwtVerify(token, new TextEncoder().encode(SECRET))
    expect(payload).toMatchObject({ sub: 'u1', purpose: 'session', tv: 2, email: 'sam@example.com' })
    expect((payload.exp as number) - (payload.iat as number)).toBeLessThanOrEqual(300)
  })

  it('uses another workspace when asked', async () => {
    const seen: Request[] = []
    const appFetch = async (r: Request) => {
      seen.push(r)
      return new Response('[]')
    }
    await rpc(fakeEnv(user), appFetch, 'tools/call', { name: 'list_vehicles', arguments: { workspaceId: 't2' } })
    expect(seen[0].headers.get('x-team-id')).toBe('t2')
  })

  it('turns API errors into plain messages', async () => {
    const appFetch = async () => new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 })
    const body = await rpc(fakeEnv(user), appFetch, 'tools/call', { name: 'delete_client', arguments: { id: 'c1' } })
    expect(body.result.isError).toBe(true)
    expect(body.result.content[0].text).toMatch(/^Not allowed/)
  })

  it('stops working after "log out everywhere" or a password change', async () => {
    const appFetch = jest.fn()
    const loggedOut = await rpc(fakeEnv({ ...user, tokenVersion: 3 }), appFetch, 'tools/call', {
      name: 'get_dashboard',
      arguments: {},
    })
    expect(loggedOut.result.isError).toBe(true)
    expect(loggedOut.result.content[0].text).toMatch(/signed out/)

    const newPassword = await rpc(fakeEnv({ ...user, passwordChangedAt: Date.now() }), appFetch, 'tools/call', {
      name: 'get_dashboard',
      arguments: {},
    })
    expect(newPassword.result.isError).toBe(true)
    expect(appFetch).not.toHaveBeenCalled()
  })

  it('rejects arguments the tool does not take', async () => {
    const appFetch = jest.fn()
    const body = await rpc(fakeEnv(user), appFetch, 'tools/call', {
      name: 'update_delivery_status',
      arguments: { id: 'd1', status: 'teleported' },
    })
    expect(JSON.stringify(body)).toMatch(/error|invalid/i)
    expect(appFetch).not.toHaveBeenCalled()
  })

  it('keeps fields the AI left out when a route saves the whole record', async () => {
    const seen: Request[] = []
    const appFetch = async (r: Request) => {
      seen.push(r)
      if (r.method === 'GET') {
        return new Response(
          JSON.stringify({
            id: 'v1',
            name: 'Van 1',
            mileage: 42000,
            licensePlate: 'ABC 123',
            driver: 'Ana',
            assignedDriverId: 'u9',
          })
        )
      }
      return new Response(JSON.stringify({ id: 'v1' }))
    }
    const body = await rpc(fakeEnv(user), appFetch, 'tools/call', {
      name: 'update_vehicle',
      arguments: { id: 'v1', status: 'inactive' },
    })
    expect(body.result.isError).toBe(false)
    expect(seen.map((r) => r.method)).toEqual(['GET', 'PUT'])
    expect(await seen[1].json()).toEqual({ name: 'Van 1', mileage: 42000, licensePlate: 'ABC 123', status: 'inactive' })
  })

  it('does not save when the current record cannot be read', async () => {
    const seen: Request[] = []
    const appFetch = async (r: Request) => {
      seen.push(r)
      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
    }
    const body = await rpc(fakeEnv(user), appFetch, 'tools/call', {
      name: 'update_client',
      arguments: { id: 'c1', phone: '416-555-0100' },
    })
    expect(body.result.isError).toBe(true)
    expect(seen.map((r) => r.method)).toEqual(['GET'])
  })
})
