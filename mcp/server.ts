/**
 * The /mcp endpoint (Streamable HTTP, stateless). The OAuth provider in worker.ts checks the
 * access token first and hands the connection's props to this handler.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { callApi, ConnectionRevokedError, type BridgeEnv, type ConnectionProps } from './bridge'
import { mergeChanges, TOOLS, workspaceIdShape } from './tools'

export const SERVER_INSTRUCTIONS = [
  'Stopline is delivery dispatch for small teams: deliveries (stops), drivers, vehicles, maintenance, clients and the team.',
  'Start with get_dashboard for how today is going. Use list_drivers to find a driver id before assigning work.',
  'Every tool acts as the signed-in person, with their role’s permissions, in the workspace they picked when connecting (pass workspaceId to use another one from list_workspaces).',
  'Before any delete or remove tool, show the person exactly what will be removed and get a clear yes.',
].join(' ')

function textResult(value: unknown, isError = false) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  return { content: [{ type: 'text' as const, text }], isError }
}

/** Turns an API error into a short message the AI can act on. */
export function errorMessage(status: number, data: unknown): string {
  const detail =
    data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
      ? (data as { error: string }).error
      : typeof data === 'string' && data.length < 300
        ? data
        : ''
  if (status === 403) return `Not allowed: ${detail || 'your role in this workspace cannot do this.'}`
  if (status === 404) return `Not found: ${detail || 'check the id.'}`
  if (status === 409) return `${detail || 'Pick a workspace first.'} Use list_workspaces and pass workspaceId.`
  if (status === 429) return 'Too many requests. Wait a minute and try again.'
  return `Stopline said (${status}): ${detail || 'something went wrong.'}`
}

export function buildServer(
  env: BridgeEnv,
  appFetch: (r: Request) => Promise<Response>,
  origin: string,
  props: ConnectionProps
) {
  const server = new McpServer({ name: 'stopline', version: '1.0.0' }, { instructions: SERVER_INSTRUCTIONS })
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: { ...tool.input, ...workspaceIdShape },
        annotations: {
          title: tool.title,
          readOnlyHint: Boolean(tool.readOnly),
          destructiveHint: Boolean(tool.destructive),
          openWorldHint: false,
        },
      },
      async (args: Record<string, unknown>) => {
        const { workspaceId, ...rest } = args
        try {
          const workspace = workspaceId as string | undefined
          let call = tool.call(rest)
          if (tool.mergeWithCurrent) {
            const current = await callApi(env, appFetch, origin, props, tool.mergeWithCurrent.read(rest), workspace)
            if (!current.ok) return textResult(errorMessage(current.status, current.data), true)
            call = { ...call, body: mergeChanges(current.data, call.body, tool.mergeWithCurrent.omit) }
          }
          const result = await callApi(env, appFetch, origin, props, call, workspace)
          return result.ok
            ? textResult(result.data ?? { ok: true })
            : textResult(errorMessage(result.status, result.data), true)
        } catch (error) {
          if (error instanceof ConnectionRevokedError) return textResult(error.message, true)
          throw error
        }
      }
    )
  }
  return server
}

export async function handleMcp(
  request: Request,
  env: BridgeEnv,
  appFetch: (r: Request) => Promise<Response>,
  props: ConnectionProps
): Promise<Response> {
  const origin = new URL(request.url).origin
  const server = buildServer(env, appFetch, origin, props)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  return transport.handleRequest(request)
}
