/**
 * Server helpers for connecting AI apps (Claude, ChatGPT) over MCP.
 *
 * The OAuth provider in worker.ts puts its helpers on the Worker env as OAUTH_PROVIDER. The
 * approval page passes its own query string to our API routes, which rebuild the
 * /oauth/authorize request from it. Consent uses the provider's one-time, browser-bound handle.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare'
import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider'
import type { NextApiRequest, NextApiResponse } from 'next'

export function oauthHelpers(): OAuthHelpers | null {
  try {
    const env = getCloudflareContext().env as unknown as { OAUTH_PROVIDER?: OAuthHelpers }
    return env.OAUTH_PROVIDER ?? null
  } catch {
    return null
  }
}

function originOf(req: NextApiRequest): string {
  const host = req.headers.host || 'localhost'
  const proto = host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https'
  return `${proto}://${host}`
}

/** A web Request for the provider, carrying the browser's cookies (the consent handle is bound to them). */
export function providerRequest(req: NextApiRequest, search: string, method: 'GET' | 'POST' = 'GET'): Request {
  const query = search.startsWith('?') ? search.slice(1) : search
  const headers = new Headers()
  if (req.headers.cookie) headers.set('cookie', req.headers.cookie)
  return new Request(`${originOf(req)}/oauth/authorize?${query}`, { method, headers })
}

/** Copies the provider's response headers (consent cookie, no-framing) onto the API response. */
export function applyHeaders(res: NextApiResponse, headers: Headers) {
  const cookies: string[] = []
  headers.forEach((value, key) => {
    const name = key.toLowerCase()
    if (name === 'set-cookie') cookies.push(value)
    else if (name !== 'location' && name !== 'content-type') res.setHeader(key, value)
  })
  const extra = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.()
  const all = extra && extra.length ? extra : cookies
  if (all.length) res.setHeader('Set-Cookie', all)
}

/**
 * The message to show for a failed connection, or null if the error is not about the request.
 * Checked by name: the Next.js bundle and the Worker entry each carry their own copy of the
 * library, so `instanceof` does not match errors thrown by env.OAUTH_PROVIDER.
 */
export function connectionError(error: unknown): { message: string; redirectTo?: string } | null {
  const name = (error as { name?: unknown } | null)?.name
  if (name === 'AuthorizationError') {
    const { description, redirectTo } = error as { description?: string; redirectTo?: string }
    return {
      message: description || 'This connection link is not valid. Start again from your AI app.',
      redirectTo,
    }
  }
  if (name === 'CimdFetchError') return { message: 'This AI app could not be verified. Start again from your AI app.' }
  return null
}
