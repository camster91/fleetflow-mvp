<p align="center">
  <img src="public/brand/logo/logo-horizontal.svg" alt="Fleetvera" width="320">
</p>

# Fleetvera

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

## License

MIT. See [LICENSE](LICENSE).
