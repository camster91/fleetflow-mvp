# Core app on Cloudflare

**Why:** Fleetvera was not running anywhere and had grown far past what it needs. The owner asked for a simple, working app on Cloudflare.

**Keep:** login (with two-factor), dashboard, vehicles, deliveries, maintenance, clients, team, the driver's phone view.

**Drop:** billing, reports, AI, document scanning, QuickBooks, Maps, vending machines, SOPs, announcements, the platform admin pages, the public API, the Postgres/Docker setup and the `replacement/` rebuild. All of it stays in Git history.

**How:** keep Next.js and OpenNext; D1 only. D1 cannot run interactive transactions, so writes run in a safe order, with unique indexes settling races (`lib/runWrites.ts`). Considered moving to vinext: more change for no user benefit now.

**Security:** the open "first visitor becomes admin" page is gone. Only the owner of the `ADMIN_EMAIL` inbox can become the first admin.

**Left alone:** tables for dropped features stay in D1, empty and unused.
