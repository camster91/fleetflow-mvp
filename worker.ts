/**
 * Worker entry: the Next.js app (built by OpenNext) behind an OAuth provider that adds the
 * /mcp endpoint for AI apps such as Claude and ChatGPT.
 *
 * - /mcp needs an OAuth access token; the connection's props reach handleMcp.
 * - /oauth/token and /oauth/register are handled by the provider.
 * - Everything else, including the /oauth/authorize approval page, goes to the Next.js app,
 *   which can reach the provider's helpers as env.OAUTH_PROVIDER.
 */
import { OAuthProvider } from '@cloudflare/workers-oauth-provider'
// @ts-ignore: built by `opennextjs-cloudflare build` before wrangler bundles this file.
import { default as nextApp } from './.open-next/worker.js'
import { handleMcp } from './mcp/server'
import type { BridgeEnv, ConnectionProps } from './mcp/bridge'

type Env = BridgeEnv & Record<string, unknown>
type Ctx = { props: ConnectionProps; waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void }

const mcpHandler = {
  async fetch(request: Request, env: Env, ctx: Ctx) {
    const appFetch = (inner: Request) => nextApp.fetch(inner, env, ctx) as Promise<Response>
    return handleMcp(request, env, appFetch, ctx.props)
  },
}

/** The app's public address (NEXTAUTH_URL, e.g. https://stopline.app). AI-app tokens are bound to its /mcp. */
function mcpResource(env: Env): string {
  const configured = typeof env.NEXTAUTH_URL === 'string' ? env.NEXTAUTH_URL.trim() : ''
  try {
    return new URL('/mcp', configured).toString()
  } catch {
    return 'https://stopline.app/mcp'
  }
}

let provider: OAuthProvider<Env> | null = null

function oauthProvider(env: Env): OAuthProvider<Env> {
  provider ??= new OAuthProvider<Env>({
    apiRoute: '/mcp',
    apiHandler: mcpHandler,
    defaultHandler: nextApp,
    authorizeEndpoint: '/oauth/authorize',
    tokenEndpoint: '/oauth/token',
    clientRegistrationEndpoint: '/oauth/register',
    scopesSupported: ['stopline'],
    resourceMetadata: { resource: mcpResource(env), resource_name: 'Stopline' },
    // Claude identifies itself with a metadata document URL; other apps register themselves.
    clientIdMetadataDocumentEnabled: true,
    // Access tokens last an hour and refresh quietly; a connection lasts until it is revoked.
    accessTokenTTL: 3600,
  })
  return provider
}

const worker = {
  fetch(request: Request, env: Env, ctx: Ctx) {
    return oauthProvider(env).fetch(request, env, ctx as never)
  },
}

export default worker
