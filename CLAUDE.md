# CLAUDE.md — Stopline (formerly Fleetvera) (repo: fleetflow-mvp)

The owner's rules for how to build (for every person and agent) are in AGENTS.md; follow them:
@AGENTS.md

## What this is

A fleet management app for small delivery teams, branded **Stopline** (formerly Fleetvera; the Worker, D1 database and some internal names still say fleetvera or FleetFlow). Kept deliberately small: vehicles, deliveries, maintenance, clients, team, and the driver's phone view. Commands and deploy steps are in README.md.

## Stack

- Next.js Pages Router (do not switch to the App Router) on Cloudflare Workers through OpenNext
- Prisma on Cloudflare D1. The `DB` binding is in `wrangler.jsonc`; there is no database URL.
- Own JWT login (`lib/auth.ts`, HTTP-only `token` cookie). Do not add a second session system.
- No email is sent. Account links are made in the app and shared by hand (`lib/passwordLinks.ts`).

## Database rules

- D1 has no interactive transactions: `prisma.$transaction(async tx => ...)` throws. Use `runWrites` (`lib/runWrites.ts`). It does **not** roll back, so order writes so that stopping partway is safe, and let unique indexes settle races.
- Change the schema in `prisma/schema.prisma`, then add a new numbered file in `d1/migrations`. Never edit a migration that has been applied to production.

## Getting in

- The first admin comes from `npm run account-link`. Everyone else gets a link from the Team page.

## Do not

- Commit secrets. Local values go in `.dev.vars` (ignored by git).
