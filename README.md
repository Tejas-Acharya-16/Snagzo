# Snagzo

[![Storefront CI](https://github.com/Tejas-Acharya-16/Snagzo/actions/workflows/ci.yml/badge.svg)](https://github.com/Tejas-Acharya-16/Snagzo/actions/workflows/ci.yml)
[![Back office CI](https://github.com/Tejas-Acharya-16/Snagzo/actions/workflows/java-ci.yml/badge.svg)](https://github.com/Tejas-Acharya-16/Snagzo/actions/workflows/java-ci.yml)
[![CodeQL](https://github.com/Tejas-Acharya-16/Snagzo/actions/workflows/codeql.yml/badge.svg)](https://github.com/Tejas-Acharya-16/Snagzo/actions/workflows/codeql.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-0D100E)](LICENSE)

An online store for original brand clothes that each have one small flaw, sold at 70 to 90 percent off the tag
(small flaw 70 to 80, medium 75 to 80, large 80 to 90), with the staff app that packs and ships the orders.
Every piece exists once, so the hard problems are selling it exactly once, never losing a paid order, keeping
customer details safe, and running on free plans.

The store is live and has taken real orders since 25 Dec 2026, with Razorpay and cash on delivery. Between drops
every piece shows as sold out.

**The Java side in one minute.** Two Spring Boot services on Java 21 sit behind the store:
- [`core-service/`](core-service), the **Commerce Core**: pricing, size fit, checkout and alerts. It only answers calls the
  Worker signs with HMAC, runs on virtual threads, rate-limits per buyer with Bucket4j, and is brought in with the
  strangler-fig pattern: shadow mode first, then a switch, with the old path as a working fallback.
- [`ops-service/`](ops-service), the **back office**: packing, shipping, roles, an event-log consumer and a CQRS read model.

The hard problem is selling a one-of-a-kind piece exactly once. In the Core's integration test, 64 buyers on 64
virtual threads press Buy on the same piece at the same moment against a real Postgres: **1 order, 63 clean 409s,
0 oversold, p95 between 125 and 200 ms** in local runs on a pool of 4 connections. A load test sends 2,000 signed
requests over HTTP from 200 buyers, 64 at a time: 820 to 880 requests a second in local runs, p95 about 105 to 110 ms, no errors.
CI runs both on every push, with their own Postgres (Testcontainers), and prints the numbers in the job summary. The decisions behind it are
in [`docs/adr/`](docs/adr).

<p>
  <img src="docs/screens/storefront-home.jpg" alt="Snagzo storefront home page" width="62%">
  <img src="docs/screens/ops-order-phone.png" alt="Back office order page on a phone" width="22%">
</p>

## Three parts, one database

| | Storefront (buyers) | Back office (staff) |
|---|---|---|
| Code | `src/`, `worker/` | [`ops-service/`](ops-service) (Java), [`ops-web/`](ops-web) (React) |
| Stack | Next.js 16, React 19, TypeScript, zod | **Java 21, Spring Boot 3.5**, Spring Security, Spring Data JPA, Spring AI, Flyway, Resilience4j; React 19, **Redux Toolkit + RTK Query**, Tailwind |
| Runs on | Cloudflare Workers (OpenNext), Queues, cron | One container: Docker, Docker Compose or Kubernetes |
| Database | Supabase Postgres through PostgREST | The same Postgres through JDBC; owns only its `ops_*` tables |
| Does | Catalogue, flaw display, bag, offers, referrals, Razorpay and cash on delivery, support chat | Pack, ship and deliver orders; dashboard; review approval; referral rewards; AI listing helper; team and roles |

The third part, the **Commerce Core** ([`core-service/`](core-service), Java 21, Spring Boot 3.5, JdbcClient, Bucket4j,
Caffeine, Micrometer and OpenTelemetry), takes pricing, Fit Studio and checkout off the Worker one switch at a time.
Its design is in [`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md#commerce-core-java).

```mermaid
flowchart LR
  B[Buyer] -->|Next.js on Workers| W[Storefront]
  S[Owner / packer] -->|React + Redux| O[ops-service: Spring Boot]
  W -->|PostgREST| DB[(Postgres)]
  O -->|JPA, JDBC| DB
  W --> RZP[Razorpay]
  DB -->|trigger, same transaction| EV[(order_events: hash-chained log)]
  EV -->|outbox publisher| Q[[Cloudflare Queue]] --> C[Consumers: owner alerts]
  EV -->|consumer group, committed offsets| O
  O -->|CQRS read model| DB
  P[Prometheus + Grafana] --> O
```

## Engineering

Details and measurements in [`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md); APIs in
[`docs/api/openapi.json`](docs/api/openapi.json) and the back office's Swagger UI.

**Data and correctness**
- **Exactly-once selling:** per-piece advisory locks taken in a fixed order, all-or-nothing holds, first payment wins. Race tests run 2,400 transactions over 8 connections with zero double sales, and the Java checkout's race test sends 64 buyers at one piece: one order, 63 refusals, nothing oversold.
- **Order state machine:** `paid → packed → shipped → delivered` in Java, written as a compare-and-set, so two packers pressing the same button give one change and one 409 (tested with two threads on a real Postgres).
- **Tamper-evident history:** every order event is SHA-256 chained to the one before, verified identically in SQL, TypeScript and Java.
- **Events:** transactional outbox (trigger in the same transaction) to a queue with idempotent consumers and a dead-letter queue; the Java service reads the same log as a consumer group with committed offsets and builds a CQRS sales read model.
- **One source of truth for rules:** shared test vectors in [`contracts/`](contracts) make the Java and TypeScript code agree on encryption, event hashes and all 100 pricing cases.

**Security**
- AES-256-GCM sealing of customer details bound to each order id, HMAC phone lookups, key rotation.
- Staff sign-in with BCrypt, 15-minute JWTs, rotating refresh tokens in an httpOnly SameSite=Strict cookie with reuse detection, account lockout, rate limits, owner and packer roles enforced per endpoint.
- Razorpay signatures checked against our own order record; webhooks and browser confirmations are idempotent.
- CodeQL, gitleaks, CSP, no secrets in the repo.

**Reliability and operations**
- Circuit breakers, timeouts and jittered retries (TypeScript and Resilience4j); request ids and JSON logs everywhere.
- Micrometer metrics, health probes, a Grafana dashboard, Kubernetes manifests with HPA, PDB, network policy and a read-only root filesystem.
- AI features (support chat, listing helper, review check) are optional, fenced by rules and fall back to plain templates.

**Tests and delivery**
- Storefront: 275 unit tests, database tests, 76 Playwright browser and accessibility tests.
- Commerce Core: 39 JUnit tests, including a 64-buyer race and a 2,000-request load test, including contract tests that hold the Java pricing and fit engines to the TypeScript ones case by case, ArchUnit rules, and checkout and drop-alert tests on Postgres 16 with the shop's own migrations; line coverage about 83 percent against a 75 percent gate.
- Back office: 53 JUnit tests including ArchUnit architecture rules and Testcontainers integration tests on Postgres 16 with the storefront's own migrations; line coverage 85 percent against a 70 percent gate; Vitest and Testing Library tests for the React app.
- CI builds the Docker image, starts the whole stack with Compose, signs in and checks the API end to end. Deploys need an approval; rollback is one click.

## Run the back office in one command

```bash
cp deploy/.env.example .env     # set OPS_OWNER_EMAIL and a bcrypt OPS_OWNER_PASSWORD_HASH
docker compose --profile demo up --build
# http://localhost:8080  (a month of made-up orders to click through)
# add --profile observability for Prometheus on :9090 and Grafana on :3001
```

<img src="docs/screens/ops-dashboard.png" alt="Back office dashboard with demo data" width="85%">

More in [`ops-service/README.md`](ops-service/README.md).

## Run the storefront on your computer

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

1. Supabase: create a project, then run `supabase/migrations/001` to `007` in the SQL editor, in number order. Skipping 006 breaks
   payment marking once an order is packed, and the back office.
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
supabase/migrations/      001 tables, 002 safer holds and payments, 003 reviews, 004 order events and idempotency, 005 encrypted contact details, 006 fulfilment statuses, 007 listings sold many times
supabase/tests/           database tests and a many-connections race test: `supabase/tests/run.sh`
wrangler.jsonc            Cloudflare Workers settings (no secrets)
src/components/           the defect map, hero tag, cards, bag
src/app/                  pages
src/content/policies.ts   shipping, returns, privacy, terms, complaints (drafts)
tools/listing-maker.html  offline tool to pin flaws and make a listing
scripts/                  photos, validation, launch check, owner's orders list, load test, API spec, sample art
docs/                     system design, API spec, design system, security, support chat, photo guide
ops-service/              back office API: Spring Boot, Java 21 (orders, auth, events, reviews, referrals, AI)
ops-web/                  back office app: React, Redux Toolkit, RTK Query
contracts/vectors/        test vectors both languages must match (encryption, event hashes, prices)
deploy/                   Kubernetes manifests, Prometheus and Grafana, local database init, demo data
docker-compose.yml        the back office with its own Postgres, one command
```

## Licence

Code: MIT (`LICENSE`). The Snagzo name, logo, photos and shop copy are not licensed: see `TRADEMARKS.md`. Security reports: `.github/SECURITY.md`. Contributing: `CONTRIBUTING.md`.

## Docs

- `docs/SYSTEM_DESIGN.md`: architecture, order events, failure handling, encryption, measured capacity, where each pattern came from
- `ops-service/README.md`: the Java back office: what it does, settings, API, tests, deploy
- `docs/HOSTING.md`: where each part runs (Cloudflare, Supabase, Cloud Run, email) and the steps to put it online
- `docs/api/openapi.json`: the API, generated from the request schemas
- `docs/ARCHITECTURE.md`: short map of pages and routes
- `docs/DESIGN.md`: the visual system and why it looks the way it does
- `docs/SUPPORT_CHAT.md`: the support chat, its safety rules, how to switch the AI on and test it
- `docs/SECURITY.md`: security and ship check with evidence
- `docs/SEO.md`: search and share setup, audit results, launch steps
- `docs/PHOTO_GUIDE.md`: how to photograph a piece
- `CLAUDE.md`: rules for any AI coding assistant working on this repo
