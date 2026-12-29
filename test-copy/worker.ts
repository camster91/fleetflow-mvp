/**
 * The Stopline test copy: the real app with a pretend Google Maps in front of it and a page that signs you
 * in as a made-up person. Only test-copy/wrangler.jsonc uses this file.
 */
import { SignJWT } from 'jose'
import stopline from '../worker'
import { pretendGoogle } from './google'
import { PEOPLE, startOver, type Person, type TestDb } from './seed'

type Env = Parameters<typeof stopline.fetch>[1] & {
  DB: TestDb
  JWT_SECRET: string
  TEST_COPY?: string
}
type Ctx = Parameters<typeof stopline.fetch>[2]

const DOOR = '/test-copy'
/** Not needed for looking at screens, and not safe to leave open on a page anyone can reach. */
const SWITCHED_OFF = ['/mcp', '/oauth/', '/api/oauth/', '/api/auth/signup', '/auth/signup', '/api/billing/']
const WEEK = 7 * 24 * 60 * 60

// The app calls Google with fetch(). Here that call gets a made-up answer and never leaves the Worker.
const realFetch = globalThis.fetch.bind(globalThis)
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input as RequestInfo, init)
  return new URL(request.url).hostname === 'routes.googleapis.com' ? pretendGoogle(request) : realFetch(request)
}) as typeof fetch

async function sessionFor(env: Env, who: Person): Promise<string | null> {
  const { id, email, name, role } = PEOPLE[who]
  const user = await env.DB.prepare('SELECT tokenVersion FROM User WHERE id = ?')
    .bind(id)
    .first<{ tokenVersion: number }>()
  if (!user) return null
  return new SignJWT({ purpose: 'session', sub: id, email, name, role, tv: user.tokenVersion })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(new TextEncoder().encode(env.JWT_SECRET))
}

/** Made-up data, then Best route switched on the way the owner would do it: by saving a key in Settings. */
async function setUp(origin: string, env: Env, ctx: Ctx): Promise<void> {
  await startOver(env.DB)
  const saved = await stopline.fetch(
    new Request(`${origin}/api/settings/maps`, {
      method: 'PUT',
      headers: {
        origin,
        host: new URL(origin).host,
        'content-type': 'application/json',
        cookie: `token=${await sessionFor(env, 'owner')}`,
      },
      body: JSON.stringify({ apiKey: 'pretend-key-for-the-test-copy' }),
    }),
    env,
    ctx
  )
  if (!saved.ok) throw new Error(`The pretend Google Maps key was not saved (${saved.status})`)
}

const button = (path: string, label: string, quiet = false) =>
  `<form method="post" action="${DOOR}/${path}"><button${quiet ? ' class="quiet"' : ''}>${label}</button></form>`

const doorPage = (note = '') =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Stopline test copy</title><style>
body{font:16px/1.5 system-ui,sans-serif;color:#0f172a;background:#f8fafc;margin:0;padding:48px 20px}
main{max-width:360px;margin:auto}h1{font-size:24px;margin:0 0 8px}p{color:#475569;margin:0 0 20px}
button{width:100%;min-height:48px;margin:0 0 12px;border:0;border-radius:12px;background:#0f172a;color:#fff;font:inherit;font-weight:600;cursor:pointer}
.quiet{background:none;border:1px solid #cbd5e1;color:#0f172a}</style></head><body><main>
<h1>Stopline test copy</h1><p>${note || 'Everything here is made up. Please don’t add real customers.'}</p>
${button('driver', 'Open as the driver')}${button('owner', 'Open as the owner')}${button('reset', 'Start over', true)}
</main></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } }
  )

async function door(request: Request, url: URL, env: Env, ctx: Ctx): Promise<Response> {
  const choice = url.pathname.slice(DOOR.length + 1)
  if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) return doorPage()
  if (choice === 'reset') {
    await setUp(url.origin, env, ctx)
    return doorPage('Done. The made-up stops are back.')
  }
  if (choice !== 'driver' && choice !== 'owner') return doorPage()
  let session = await sessionFor(env, choice)
  if (!session) {
    await setUp(url.origin, env, ctx)
    session = await sessionFor(env, choice)
  }
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  const headers = new Headers({ location: PEOPLE[choice].home, 'cache-control': 'no-store' })
  headers.append('set-cookie', `token=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${WEEK}${secure}`)
  headers.append('set-cookie', `fleetflow_team=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`)
  return new Response(null, { status: 303, headers })
}

const worker = {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    if (env.TEST_COPY !== 'yes') return new Response('Not a test copy', { status: 500 })
    const url = new URL(request.url)
    if (url.pathname === '/') return Response.redirect(`${url.origin}${DOOR}`, 302)
    if (url.pathname === DOOR || url.pathname.startsWith(`${DOOR}/`)) return door(request, url, env, ctx)
    if (SWITCHED_OFF.some((path) => url.pathname === path || url.pathname.startsWith(path)))
      return new Response('Switched off in the test copy', { status: 404 })
    const response = await stopline.fetch(request, env, ctx)
    const marked = new Response(response.body, response)
    marked.headers.set('x-robots-tag', 'noindex')
    return marked
  },
}

export default worker
