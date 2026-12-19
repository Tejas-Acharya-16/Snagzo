# Snagzo website

The store for Snagzo: original brand clothes for men and women with a small flaw, sold at 70 to 90 percent off the price on the tag (small flaw 70 to 80, medium 75 to 80, large 80 to 90). The first photo is always the clean piece; the flaw is shown with its size, place and inside/outside before anyone pays. Full checkout: bag, buy now, address, coupons, buy-3 offer, referral codes, Razorpay online payment and cash on delivery.

Right now the site runs in **preview mode**: it shows clearly stamped sample pieces, ordering is closed, and nothing can be bought. It switches to real selling when you add real pieces and fill in the launch settings.

## Engineering

Built to sell each one-of-a-kind piece exactly once, never lose a paid order, and run on free plans.
Details and measurements in [`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md); API in [`docs/api/openapi.json`](docs/api/openapi.json).

- **Exactly-once selling:** per-piece advisory locks in a fixed order, all-or-nothing holds, first payment wins; 2,400-transaction race tests with zero double sales.
- **Order events:** transactional outbox (trigger in the same transaction) → Cloudflare Queue → idempotent consumers with retries and a dead-letter queue.
- **Tamper-evident history:** every order event is SHA-256 chained to the one before, verifiable in SQL and TypeScript.
- **Idempotent checkout:** `Idempotency-Key` on order placement; retries get the first answer.
- **Resilience:** circuit breakers, timeouts and jittered retries for the database, payments and the AI helper; request ids and JSON logs on every API call.
- **Customer data:** AES-256-GCM sealing bound to each order id, HMAC phone lookups, key rotation.
- **Payments:** Razorpay signatures checked against our own order record; webhook and browser confirmations are idempotent.
- **Delivery:** CI (types, 165 unit tests, database tests, browser and accessibility tests), CodeQL, gitleaks, approval-gated deploy, one-click rollback.

## Run it on your computer

You need Node.js 20 or newer.

```bash
npm install
npm run dev          # open http://localhost:3000
```

## See it without installing anything

There is a private preview link in the Claude chat where this was built (payments off, sample pieces).
To make a fresh one: `npm run preview:static` builds plain files into `preview-out/` that any static host can serve.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local site with live reload (preview mode) |
| `npm run demo` | Local site in test mode: ordering open, test payments, no real money. Try the whole checkout here |
| `npm run cf:preview` | Build for Cloudflare Workers and run it locally in the Workers runtime |
| `npm run cf:deploy` | Build and deploy to Cloudflare (see "Deploy your own copy" below) |
| `npm run samples` | Redraw the sample pieces and their listings |
| `npm run looks` | Put AI lifestyle pictures (banners) into the site |
| `npm run build` then `npm start` | The real production build, on port 3000 |
| `npm test` | Unit tests (pricing, bag safety, payments, order events, encryption, circuit breakers, policies) |
| `npm run e2e` | Browser tests, including accessibility and security headers. Needs `npm run build && npm run build:test` first |
| `npm run check` | Everything above in order. Run it before every deploy |
| `npm run db:test` | Database tests on a Postgres you run yourself (set `PGHOST`, `PGPORT`, `PGUSER`; it makes and drops a database called `snagzo_test`). Needs `psql` and `pgbench` |
| `npm run validate` | Checks `src/data/products.json`: photos exist, label photo present, every flaw has a size |
| `npm run launch-check` | Lists what is still missing before real orders can open |
| `npm run orders` | The owner's packing list with customer details decrypted (needs keys in your terminal, see `scripts/orders.ts`) |
| `npm run load-test` | Load test against a local production build (see `scripts/load-test.mjs`) |
| `npm run openapi` | Regenerate `docs/api/openapi.json` from the request schemas |
| `npm run photos -- <id> <photos...>` | Prepares photos for one piece (see below) |

## Add a real piece

1. Take the photos as in `docs/PHOTO_GUIDE.md`: front, back, brand label, then one close-up per flaw.
2. Prepare them. This rotates them, removes the location data phones hide in photos, pads them to the same shape and shrinks them:
   ```bash
   npm run photos -- levis-511-blue-32 front.jpg back.jpg label.jpg flaw1.jpg
   ```
3. Open `tools/listing-maker.html` in your browser (double-click it). Load the photos from `public/products/levis-511-blue-32/`, tap each flaw, fill in brand, size, tag price and measurements. It suggests the grade and shows the price. When every check says OK, press **Copy listing**.
4. Paste it into the list in `src/data/products.json`.
5. `npm run validate`, then `npm run check`.

To mark a piece reserved or sold, change its `"status"` in `products.json`.

## Go from preview to selling

All shop settings are in `src/config/site.ts`, and `npm run launch-check` lists what is still missing:
seller details, reviewed policies, at least 8 real pieces with samples removed, then `showSamples: false` and
`orderingOpen: true`. `npm run check` must pass before every deploy.

## Deploy your own copy

Free plans throughout (Cloudflare Workers, Queues and cron; Supabase).

1. Supabase: create a project, then run `supabase/migrations/001` to `005` in the SQL editor, in number order.
2. Cloudflare: `npx wrangler login`, then create the queues once:
   `npx wrangler queues create snagzo-order-events` and `npx wrangler queues create snagzo-order-events-dlq`.
3. Add secrets in Cloudflare (never in the repo): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PII_KEY`, `PII_HASH_KEY` (each 32 random bytes in base64;
   keep copies, a lost `PII_KEY` means old addresses cannot be read). Optional: `ANTHROPIC_API_KEY`,
   `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
4. `npm run cf:deploy`, or the approval-gated `deploy` workflow on GitHub. `/api/health` shows the version and
   whether customer data is encrypted.

The owner's own launch runbook, decisions log and business notes are kept privately, outside this repo.

## Where things are

```
src/config/site.ts        every owner setting
src/data/products.json    the catalogue
src/lib/                  pricing, cart and offers, address checks, product schema
src/lib/server/           order flow, Razorpay, store (Supabase), rate limits, circuit breakers, encryption
src/lib/events/           order events: hash chain, outbox publisher, queue consumer, owner alerts
worker/index.ts           Cloudflare Worker entry: the Next.js app plus the cron and queue handlers
src/app/api/              quote, checkout, payment verify, Razorpay webhook, stock, order, review, support chat, health
src/lib/support/          support chat: input guards, fixed answers, model call, order lookup
src/config/offers.ts      buy-3 offer, coupons, referral, bank offers (drafts)
src/config/fixes.ts       "Fix it before we ship" prices (drafts)
supabase/migrations/      001 tables, 002 safer holds and payments, 003 reviews, 004 order events and idempotency, 005 encrypted contact details
supabase/tests/           database tests and a many-connections race test: `supabase/tests/run.sh`
wrangler.jsonc            Cloudflare Workers settings (no secrets)
src/components/           the defect map, hero tag, cards, bag
src/app/                  pages
src/content/policies.ts   shipping, returns, privacy, terms, complaints (drafts)
tools/listing-maker.html  offline tool to pin flaws and make a listing
scripts/                  photos, validation, launch check, owner's orders list, load test, API spec, sample art
docs/                     system design, API spec, design system, security, support chat, photo guide
```

## Licence

Code: MIT (`LICENSE`). The Snagzo name, logo, photos and shop copy are not licensed: see `TRADEMARKS.md`. Security reports: `.github/SECURITY.md`. Contributing: `CONTRIBUTING.md`.

## Docs

- `docs/SYSTEM_DESIGN.md`: architecture, order events, failure handling, encryption, measured capacity, where each pattern came from
- `docs/api/openapi.json`: the API, generated from the request schemas
- `docs/ARCHITECTURE.md`: short map of pages and routes
- `docs/DESIGN.md`: the visual system and why it looks the way it does
- `docs/SUPPORT_CHAT.md`: the support chat, its safety rules, how to switch the AI on and test it
- `docs/SECURITY.md`: security and ship check with evidence
- `docs/SEO.md`: search and share setup, audit results, launch steps
- `docs/PHOTO_GUIDE.md`: how to photograph a piece
- `CLAUDE.md`: rules for any AI coding assistant working on this repo
