<p align="center">
  <img src="public/brand/logo/logo-horizontal.svg" alt="Fleetvera" width="320">
</p>

# Fleetvera

Fleet management for small delivery teams: vehicles, deliveries, maintenance, clients and team, plus a phone view for drivers. (The repository keeps its original name, `fleetflow-mvp`.)

Next.js (Pages Router) on Cloudflare Workers through OpenNext, with Prisma on a D1 database. Login is a code sent by email, with optional two-factor.

## Run it locally

Needs Node 22.

```bash
npm ci
cp .env.example .dev.vars   # fill in JWT_SECRET, TOKEN_ENCRYPTION_KEY and ADMIN_EMAIL
npm run preview             # builds, sets up a local database, and starts the app
```

Before committing, run `npm run ci` (lint, format, types, tests).

## Put it live

1. Log in: `npx wrangler login`
2. Set each value from `.env.example`: `npx wrangler secret put JWT_SECRET`, and so on.
3. `npm run deploy` (builds, updates the database, deploys).

To deploy on every push to `main`, connect this repository to the `fleetvera` Worker in the Cloudflare dashboard (Settings > Builds) with build command `npm run build:cf` and deploy command `npm run db:migrate && npx opennextjs-cloudflare deploy`.

The first administrator is whoever owns the `ADMIN_EMAIL` inbox: enter that address on the login page and use the code it receives. Everyone else is invited from the Team page.

## License

MIT. See [LICENSE](LICENSE).
