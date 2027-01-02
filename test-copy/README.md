# Stopline test copy

A copy of the app for looking at screens before a change goes live. It has its own Worker, D1 database and
KV store (all named `stopline-test`), made-up people and stops, and a pretend Google Maps, so it costs
nothing and never touches the live app.

- Open `/test-copy` and pick a made-up person. There is no password.
- **Start over** wipes the test database and puts the made-up stops back.
- Sign-up, payments and AI connections are switched off here.
- Anyone with the address can open it, so never put real customers in it.
- It deploys from the branch `claude/stopline-test-copy` only:
  `npm ci`, then `npm run build:cf && npx wrangler d1 migrations apply DB --remote -c test-copy/wrangler.jsonc && npx wrangler deploy -c test-copy/wrangler.jsonc`

The live Worker (`../worker.ts`, `../wrangler.jsonc`) does not use anything in this folder.
