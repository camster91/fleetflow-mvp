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

One paid plan: a monthly price that covers a few drivers, then a price for each extra driver ($29 USD with 3 drivers, then $9 each). Office users are free. Every new business gets a 14-day free trial; after that, without a subscription, it can't add new deliveries (everything else keeps working, including drivers' current stops).

- Signed in as the first administrator, open **Stripe** in the account menu (`/settings/stripe`). Save the Stripe secret key, the monthly price, how many drivers it includes and the price for each extra one. They live in the app, encrypted, not in Cloudflare.
- On save, Stopline makes the product, price, webhook and customer portal in Stripe. There is nothing to set up there by hand.
- Billing stays off, and nothing is blocked, until the key and prices are saved.
- A driver counts once they join. Adding, removing or changing the role of a driver updates the quantity on the Stripe subscription with no proration, so it changes the next bill and never the current month (`syncDriverCount` in `lib/billing.ts`).
- Business owners see their plan under **Billing** in the account menu, with Subscribe (Stripe Checkout) and Manage billing (Stripe's customer portal).

## Best route

On Deliveries, **Best route** puts a driver's stops for today in the fastest order. It uses Google's Routes API and stays hidden until a key is saved.

- Signed in as the first administrator, open **Google Maps** in the account menu (`/settings/maps`) and paste a key from a Google Cloud project with the Routes API turned on. It lives in the app, encrypted, not in Cloudflare.
- Google bills one request per planned route, not per stop (`lib/googleRoutes.ts`). Each business can plan 50 routes a day.
- Up to 25 stops per route. It goes by driving time, not by due times.

## License

MIT. See [LICENSE](LICENSE).

## Use Stopline from an AI app (MCP)

Claude, ChatGPT and other AI apps can run Stopline over MCP at `https://stopline.app/mcp`. People connect from **Settings > Connect AI**, sign in, pick a workspace and click Connect.

- `worker.ts` is the Worker entry: it wraps the OpenNext app with `@cloudflare/workers-oauth-provider`, which serves OAuth discovery, `/oauth/token` and `/oauth/register`, and protects `/mcp`. The approval page is `pages/oauth/authorize.tsx`.
- `mcp/tools.ts` lists every tool. Each tool calls an existing API route as the connected person (`mcp/bridge.ts` signs a 5-minute session token), so routes keep doing all validation and permission checks. Add a tool there when you add an API route; `__tests__/mcp/tools.test.ts` fails if a feature route has no tool.
- Person-only on purpose: sign-in, passwords, two-step sign-in, accepting invites and approving AI apps.
- "Log out everywhere" or a password change disconnects AI apps too. People can also disconnect one app from Settings > Connect AI.
- OAuth data lives in the `OAUTH_KV` namespace. The MCP address comes from `NEXTAUTH_URL`.

### Listing in Claude's and ChatGPT's directories

Signed in as the first administrator, open **App directories** in the account menu (`/settings/app-directories`).

- **Sample account for reviewers:** one press makes a normal account with made-up deliveries and shows its password once. It works for 90 days, reaches only its own workspace, and can't change its sign-in. Making it again starts over; turning it off deletes it (`lib/reviewAccount.ts`).
- **ChatGPT domain code:** paste the code OpenAI shows. Stopline serves it at `/.well-known/openai-apps-challenge`.
