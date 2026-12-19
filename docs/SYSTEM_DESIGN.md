# Snagzo system design

A store for one-of-a-kind clothes: every piece exists once, so the hard problems are selling each piece exactly
once, never losing a paid order, keeping customer details safe, and running on free plans until sales justify paying.

## Architecture

```mermaid
flowchart LR
  B[Buyer's phone] -->|HTML, images| EDGE[Cloudflare edge cache]
  B -->|/api/*| W[Worker: Next.js app via OpenNext]
  W -->|PostgREST, service key| DB[(Supabase Postgres)]
  W -->|create order| RZP[Razorpay]
  RZP -->|signed webhook| W
  W -->|questions, no tools| AI[Claude API]
  DB -->|trigger, same transaction| OUT[(order_events outbox)]
  CRON[Worker cron, every minute] -->|read new events| OUT
  CRON -->|sendBatch| Q[[Cloudflare Queue]]
  W -.->|publish right after a change| Q
  Q --> C[Worker queue consumer]
  C -->|alert| TG[Owner's Telegram]
  C -->|receipt| DB
  Q -->|after 5 failed tries| DLQ[[Dead-letter queue]]
```

Everything runs on free plans: Cloudflare Workers, Queues and cron; Supabase; GitHub Actions for a public repo.

## Selling a piece exactly once

| Step | What happens | Where |
|---|---|---|
| Hold | `hold_pieces` takes one advisory lock per piece, in a fixed order (no deadlocks), and holds all pieces or none for 15 minutes | `002_harden_holds.sql` |
| Pay | `mark_paid` takes the same locks; first captured payment wins; a late payment for a taken piece becomes `needs_refund`, never a second sale | `002_harden_holds.sql` |
| Confirm twice | The browser and the Razorpay webhook both report the payment; the second call returns `already` | `orders.ts`, webhook route |
| Retry checkout | An `Idempotency-Key` per version of the order: a double tap or a retry on a bad network gets the first answer, not a second order | `004_events.sql` `idem_claim`, checkout route |
| Proof | 8 connections race for the same pieces 2,400 times (`npm run db:test`, also in CI): zero double sales, zero deadlocks | `supabase/tests/race_*` |

## Order events: outbox, queue, consumers

Things that must happen after an order changes (alert the owner now; message the buyer and ask for a review later)
must never be lost and must never slow the checkout.

1. **Outbox.** A trigger on `orders` writes one `order_events` row in the same transaction as each insert or status
   change. If the change committed, the event exists; if it rolled back, it does not. No dual-write race.
2. **Publish.** Right after a change the Worker publishes in the background (`waitUntil`), and a cron every minute
   publishes anything still waiting. Delivery is at-least-once.
3. **Consume.** The queue consumer runs each handler once per event, using a receipt table. A failing handler is
   retried with a growing delay (10 s to 5 min); after 5 tries the message goes to the dead-letter queue.
4. **No contact details travel.** Events carry the order id, status, payment method, total and piece ids only.

This is the WealthSense pattern (transactional outbox, Kafka, idempotent consumers), with Cloudflare Queues in
Kafka's place: Kafka needs always-on brokers, Queues is managed and free up to 10,000 operations a day.

## Tamper-evident order history

Each event stores the SHA-256 of the previous event for the same order (`prev_hash`). Editing or deleting an old
event breaks every hash after it. `verify_order_chain()` checks it in SQL, `verifyChain()` checks it in
TypeScript, and a test pins both to the same vector computed by Postgres. The owner runs `npm run orders -- --verify`.
The idea comes from ShiftProof's committed audit records.

## Failure handling

| Failure | What the buyer sees | Mechanism |
|---|---|---|
| Supabase slow or down | "Try again in a minute", within 8 s, not a hang | 8 s timeout, reads retried with jittered backoff, database circuit breaker opens after 5 failures for 20 s |
| Razorpay down | Checkout says nothing was charged | Payments breaker; no retries on order creation (a retry could create a second Razorpay order) |
| AI model down | Instant fixed answers in the chat | AI breaker opens after 3 failures for 60 s |
| Payment confirmed but our confirm call fails | "Your payment is safe; it confirms on its own" | Razorpay's signed webhook confirms the order |
| Alert channel down | Nothing | Queue retries, then the dead-letter queue |
| Any unexpected error | A calm 503 with a request id, no internals | `api()` wrapper in `http.ts` |

Every API response carries `x-request-id` (Cloudflare's ray id when present), and every call logs one JSON line:
route, status, milliseconds, request id. Never bodies, phones or addresses.

## Customer data

- **Encrypted at rest.** With `PII_KEY` and `PII_HASH_KEY` set, name, phone, email and address are sealed with
  AES-256-GCM before they leave the Worker. Each value is bound to its own order id (authenticated data), so a sealed
  blob copied onto another row will not open. Keys rotate with `PII_KEY_PREVIOUS`.
- **Lookups without the number.** "Is this a first order?" uses an HMAC-SHA256 of the phone number with a separate key.
- **The owner reads orders** with `npm run orders` on a laptop; the Supabase table editor shows sealed text.
- Public pages and the order page never show a phone number or street address.

## Limits and capacity

Measured on 19 Dec 2026, local production build on a 2-core machine, `npm run load-test`:

| Test | Connections | Requests/s | p50 ms | p99 ms | Errors |
|---|---|---|---|---|---|
| Home page (HTML) | 50 | 603 | 77 | 173 | 0 |
| Product page (HTML) | 50 | 799 | 58 | 136 | 0 |
| Health check (API) | 50 | 731 | 64 | 129 | 0 |
| Stock list (API) | 50 | 900 | 50 | 100 | 0 |
| Price quote, under the rate limit | 4 | 40 | 4 | 60 | 0 |
| Price quote flood | 50 | 828 | 57 | 116 | 0 (2,596 served, 5,688 refused with 429) |

On Cloudflare, pages come from the edge cache and each API call runs in its own instance, so one machine's numbers
are a floor for our code, not a ceiling for the site. The free plans set the real limits:

| Limit (free plan) | Value | What it means for Snagzo |
|---|---|---|
| Worker requests | 100,000 a day | Page views and API calls together; images and scripts are static files and do not count |
| Worker CPU | 10 ms per request | API handlers are small JSON work, and pages are prebuilt at build time |
| Queue operations | 10,000 a day | Each event costs 3 (write, read, delete): about 3,300 events, roughly 1,500 orders a day |
| Cron triggers | 5 per account | We use 1 |
| Supabase database | 500 MB | Orders are a few KB each: hundreds of thousands of orders |
| Supabase pausing | After a week without activity | The every-minute cron touches the database, so a quiet week does not pause the store |

Past these, the first paid step is Workers Paid at $5 a month.

## Patterns, and where they came from

| Pattern | In Snagzo | First built in |
|---|---|---|
| Transactional outbox + event bus + idempotent consumers | `004_events.sql`, `src/lib/events/` | WealthSense (Kafka) |
| Idempotency keys on writes | checkout route, `idem_claim` | WealthSense (Redis) |
| Circuit breaker, retry with backoff, timeouts | `src/lib/server/resilience.ts` | WealthSense (Resilience4j) |
| Correlation id and structured logs | `api()` in `http.ts` | WealthSense |
| AES-256-GCM field encryption, HMAC lookups | `src/lib/server/pii.ts` | WealthSense security-lib |
| HMAC webhook verification | `razorpay.ts` | WealthSense |
| Rate limiting per kind of request | `http.ts`, Cloudflare rate-limit bindings | ScaleKit |
| Distributed locks with a total order | `lock_pieces` | ScaleKit |
| Load test and capacity estimate | `scripts/load-test.mjs`, this page | ScaleKit |
| CI, approval-gated deploy, one-click rollback | `.github/workflows/` | ScaleKit, WealthSense |
| Hash-chained, verifiable records | `order_events`, `verifyChain` | ShiftProof |
| Honesty rules written down and tested | `CLAUDE.md`, review and listing tests | ShiftProof |

What was deliberately left out: Kafka, Kubernetes, separate microservices, Redis and Prometheus. Each needs servers
running all day and money every month; at this size they would add failure points without adding safety. The
patterns above give the same guarantees on managed services. If Snagzo outgrows them, the outbox already has the
shape Kafka needs: the publisher is the only thing that changes.

## API

`docs/api/openapi.json` (OpenAPI 3.1) is generated from the same zod schemas the routes validate with, and a test
fails if it is stale. Regenerate with `npm run openapi`.
