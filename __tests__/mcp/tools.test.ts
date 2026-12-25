import fs from 'fs'
import path from 'path'
import { z } from 'zod'
import { TOOLS } from '../../mcp/tools'

const API_DIR = path.join(__dirname, '../../pages/api')

/** Maps a concrete API path like /api/deliveries/abc/status to its route file. */
function routeFileFor(apiPath: string): string | null {
  const parts = apiPath.replace(/^\/api\//, '').split('/')
  let dir = API_DIR
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1
    const exact = path.join(dir, parts[i])
    const dynamic = path.join(dir, '[id]')
    if (last) {
      for (const candidate of [
        `${exact}.ts`,
        path.join(exact, 'index.ts'),
        `${dynamic}.ts`,
        path.join(dynamic, 'index.ts'),
      ]) {
        if (fs.existsSync(candidate)) return candidate
      }
      return null
    }
    dir = fs.existsSync(exact) ? exact : dynamic
  }
  return null
}

const sampleArgs = { id: 'abc123', memberId: 'm1', name: 'Van 1', teamId: 't1', emails: ['a@b.co'], role: 'DRIVER' }

describe('MCP tools', () => {
  it('have unique snake_case names and descriptions', () => {
    const names = TOOLS.map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
    for (const tool of TOOLS) {
      expect(tool.name).toMatch(/^[a-z][a-z0-9_]{2,63}$/)
      expect(tool.description.length).toBeGreaterThan(20)
    }
  })

  it('each call a real API route with a method that route handles', () => {
    for (const tool of TOOLS) {
      const call = tool.call(sampleArgs)
      const file = routeFileFor(call.path.split('?')[0])
      expect({ tool: tool.name, file }).toEqual({ tool: tool.name, file: expect.any(String) })
      const source = fs.readFileSync(file as string, 'utf8')
      const handlesMethod =
        source.includes(`'${call.method}'`) ||
        (call.method === 'GET' && !/method !== 'GET'/.test(source) && /GET|listMembers/.test(source))
      expect({ tool: tool.name, method: call.method, handlesMethod }).toEqual({
        tool: tool.name,
        method: call.method,
        handlesMethod: true,
      })
    }
  })

  it('cover every feature route except sign-in and security changes', () => {
    const covered = new Set(TOOLS.map((t) => routeFileFor(t.call(sampleArgs).path)))
    const all: string[] = []
    const walk = (dir: string) =>
      fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (entry.name.endsWith('.ts')) all.push(full)
      })
    walk(API_DIR)
    // Person-only on purpose: signing in, passwords, two-step sign-in, accepting invites, AI approval itself,
    // billing (paying, Stripe keys, and Stripe's own webhook), and the platform owner's directory and Maps pages.
    // team/members is an older copy of /api/team that the app no longer calls.
    const personOnly =
      /\/api\/(auth\/(?!me|security-settings)|oauth\/|team\/(accept-invite|invite-details|members)|health|billing\/|settings\/(app-directories|maps)|openai-challenge)/
    const missing = all.filter((file) => !covered.has(file) && !personOnly.test(file.replace(/\\/g, '/')))
    expect(missing.map((f) => path.relative(API_DIR, f))).toEqual([])
  })

  it('put ids in the URL, not the body', () => {
    const update = TOOLS.find((t) => t.name === 'update_delivery')!
    const call = update.call({ id: 'd 1', notes: 'Gate code 42' })
    expect(call).toEqual({ method: 'PUT', path: '/api/deliveries/d%201', body: { notes: 'Gate code 42' } })
  })

  it('pass list search and filters as the routes’ query names', () => {
    const list = TOOLS.find((t) => t.name === 'list_deliveries')!
    expect(list.call({ search: 'acme', status: 'problem', limit: 10 }).query).toMatchObject({
      q: 'acme',
      status: 'problem',
      limit: 10,
      summary: true,
    })
  })

  it('reject fields the API would reject', () => {
    const create = TOOLS.find((t) => t.name === 'create_delivery')!
    const schema = z.object(create.input).strict()
    expect(schema.safeParse({ customer: 'Acme', address: '1 Main St' }).success).toBe(true)
    expect(schema.safeParse({ address: '1 Main St' }).success).toBe(false)
    expect(schema.safeParse({ customer: 'Acme', address: '1 Main St', status: 'teleported' }).success).toBe(false)
  })

  it('mark deletes as destructive and reads as read-only', () => {
    for (const tool of TOOLS) {
      const method = tool.call(sampleArgs).method
      if (method === 'DELETE') expect(tool.destructive).toBe(true)
      if (tool.readOnly) expect(method).toBe('GET')
    }
  })

  it('let the AI reschedule maintenance', () => {
    const update = TOOLS.find((t) => t.name === 'update_maintenance')!
    const schema = z.object(update.input).strict()
    expect(
      schema.safeParse({ id: 'm1', dueDate: '2027-01-15', notes: 'Bring the spare', partsNeeded: ['filter'] }).success
    ).toBe(true)
    expect(schema.safeParse({ id: 'm1', dueDate: 'next week' }).success).toBe(false)
  })
})
