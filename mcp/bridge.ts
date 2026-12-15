/**
 * Runs an MCP tool's API call inside the app, as the person who connected the AI app.
 *
 * For each call it signs a short session token for that person (same format as the sign-in
 * cookie) and sends the request straight to the Next.js app in this Worker. The API route then
 * applies the usual permission checks, so the AI can do exactly what the person can do.
 */
import { SignJWT } from 'jose'
import type { ApiCall } from './tools'

/** Saved with the connection when the person approves it. */
export interface ConnectionProps {
  userId: string
  /** Workspace picked on the approval page. */
  teamId: string | null
  /** User.tokenVersion when approved: "Log out everywhere" disconnects AI apps too. */
  tokenVersion: number
  /** When the person approved, in ms. Changing the password disconnects AI apps approved earlier. */
  approvedAt: number
}

/** The slice of the D1 binding the bridge uses. */
interface D1Like {
  prepare(sql: string): { bind(...values: unknown[]): { first<T>(): Promise<T | null> } }
}

export interface BridgeEnv {
  DB: D1Like
  JWT_SECRET: string
}

type AppFetch = (request: Request) => Promise<Response>

export class ConnectionRevokedError extends Error {
  constructor() {
    super('This connection was signed out. Reconnect Stopline in your AI app to keep going.')
  }
}

interface UserRow {
  email: string
  name: string | null
  role: string
  tokenVersion: number | null
  passwordChangedAt: string | number | null
}

async function loadUser(env: BridgeEnv, props: ConnectionProps): Promise<UserRow> {
  const user = await env.DB.prepare('SELECT email, name, role, tokenVersion, passwordChangedAt FROM User WHERE id = ?')
    .bind(props.userId)
    .first<UserRow>()
  if (!user) throw new ConnectionRevokedError()
  if ((user.tokenVersion ?? 0) !== props.tokenVersion) throw new ConnectionRevokedError()
  if (user.passwordChangedAt !== null && user.passwordChangedAt !== undefined) {
    const changed =
      typeof user.passwordChangedAt === 'number' ? user.passwordChangedAt : Date.parse(user.passwordChangedAt)
    if (Number.isFinite(changed) && changed > props.approvedAt) throw new ConnectionRevokedError()
  }
  return user
}

/** A five-minute session token for one tool call. */
export async function signToolToken(secret: string, userId: string, user: UserRow): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({
    purpose: 'session',
    sub: userId,
    email: user.email,
    name: user.name,
    role: user.role,
    tv: user.tokenVersion ?? 0,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt(now)
    .setExpirationTime(now + 300)
    .sign(new TextEncoder().encode(secret))
}

export function buildUrl(origin: string, call: ApiCall): string {
  const url = new URL(call.path, origin)
  for (const [key, value] of Object.entries(call.query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  return url.toString()
}

export interface ApiResult {
  ok: boolean
  status: number
  data: unknown
}

export async function callApi(
  env: BridgeEnv,
  appFetch: AppFetch,
  origin: string,
  props: ConnectionProps,
  call: ApiCall,
  workspaceId?: string
): Promise<ApiResult> {
  const user = await loadUser(env, props)
  const token = await signToolToken(env.JWT_SECRET, props.userId, user)
  const headers = new Headers({
    host: new URL(origin).host,
    cookie: `token=${token}`,
    origin,
    referer: `${origin}/`,
    accept: 'application/json',
    'user-agent': 'Stopline MCP',
  })
  const teamId = workspaceId || props.teamId
  if (teamId) headers.set('x-team-id', teamId)
  let body: string | undefined
  if (call.method !== 'GET' && call.body !== undefined) {
    headers.set('content-type', 'application/json')
    body = JSON.stringify(call.body)
  }
  if (call.method === 'POST') headers.set('idempotency-key', `mcp-${crypto.randomUUID()}`)

  const response = await appFetch(new Request(buildUrl(origin, call), { method: call.method, headers, body }))
  const text = await response.text()
  let data: unknown = text
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    /* keep text */
  }
  if (response.status === 401) throw new ConnectionRevokedError()
  return { ok: response.ok, status: response.status, data }
}
