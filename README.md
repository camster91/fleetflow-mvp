<p align="center">
  <img src="public/brand/logo/logo-horizontal.svg" alt="Stopline" width="320">
</p>

# Stopline

Fleet management for small delivery teams: vehicles, deliveries, maintenance, clients and team, plus a phone view for drivers. (The repository keeps its original name, `fleetflow-mvp`.)

Next.js (Pages Router) on Cloudflare Workers through OpenNext, with Prisma on a D1 database. People sign in with an email and password, with optional two-factor. The app sends no email.

## Run it locally

Needs Node 22.

```bash
npm ci
cp .env.example .dev.vars   # fill in JWT_SECRET and TOKEN_ENCRYPTION_KEY
npm run preview             # builds, sets up a local database, and starts the app
```

Before committing, run `npm run ci` (lint, format, types, tests).

## Put it live

1. Log in: `npx wrangler login`
2. Set each value from `.env.example`: `npx wrangler secret put JWT_SECRET`, and so on.
3. `npm run deploy` (builds, updates the database, deploys).

To deploy on every push to `main`, connect this repository to the `fleetvera` Worker in the Cloudflare dashboard (Settings > Builds) with build command `npm run build:cf` and deploy command `npm run db:migrate && npx opennextjs-cloudflare deploy`.

## Accounts

- **First administrator:** run `npm run account-link` and open the link it prints.
- **Teammates:** the owner makes a link on the Team page and sends it by text or chat.
- **Forgot password:** the owner makes a reset link on the Team page. If the owner is locked out, run `npm run account-link -- their@email.com`.

For the local database, add `-- --local`.

## Billing

One paid plan. Every new business gets a 14-day free trial; after that, without a subscription, it can't add new deliveries (everything else keeps working, including drivers' current stops).

- Signed in as the first administrator, open **Stripe** in the account menu (`/settings/stripe`). Save the Stripe secret key, the monthly price, and the webhook signing secret. These live in the app, encrypted, not in Cloudflare.
- In Stripe, add a webhook to `https://stopline.app/api/billing/webhook` for `checkout.session.completed` and `customer.subscription.created`, `.updated` and `.deleted`, and save the customer portal settings.
- Billing stays off, and nothing is blocked, until the key, the webhook secret and a price are all saved.
- Business owners see their plan under **Billing** in the account menu, with Subscribe (Stripe Checkout) and Manage billing (Stripe's customer portal).

## License

MIT. See [LICENSE](LICENSE).

## Use Stopline from an AI app (MCP)

Claude, ChatGPT and other AI apps can run Stopline over MCP at `https://stopline.app/mcp`. People connect from **Settings > Connect AI**, sign in, pick a workspace and click Connect.

- `worker.ts` is the Worker entry: it wraps the OpenNext app with `@cloudflare/workers-oauth-provider`, which serves OAuth discovery, `/oauth/token` and `/oauth/register`, and protects `/mcp`. The approval page is `pages/oauth/authorize.tsx`.
- `mcp/tools.ts` lists every tool. Each tool calls an existing API route as the connected person (`mcp/bridge.ts` signs a 5-minute session token), so routes keep doing all validation and permission checks. Add a tool there when you add an API route; `__tests__/mcp/tools.test.ts` fails if a feature route has no tool.
- Person-only on purpose: sign-in, passwords, two-step sign-in, accepting invites and approving AI apps.
- "Log out everywhere" or a password change disconnects AI apps too. People can also disconnect one app from Settings > Connect AI.
- OAuth data lives in the `OAUTH_KV` namespace. The MCP address comes from `NEXTAUTH_URL`.
