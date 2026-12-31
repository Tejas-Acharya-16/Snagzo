# Snagzo Commerce Core (core-service)

The Java side of the shop that buyers actually touch. Spring Boot 3.5 on Java 21 (virtual threads), behind the
Cloudflare Worker. It owns the business rules: catalogue, prices and quotes, Fit Studio, checkout, Friday drop alerts
and photo try-on. The Worker keeps a working fallback for every call, so a sleeping free-tier Core never stops a sale.

```mermaid
flowchart LR
  B[Buyer] --> W[Cloudflare Worker: Next.js storefront]
  W -->|signed HMAC, x-client-ip, traceparent| C[Commerce Core: Spring Boot, Java 21]
  W -.->|Core asleep or slow: same rules in TypeScript| W
  C -->|JdbcClient, Hikari| DB[(Supabase Postgres)]
  W -->|PostgREST| DB
  DB -->|hold_pieces, mark_cod_placed: advisory locks| DB
  C -->|create order, never retried| RZP[Razorpay]
  C -->|VAPID empty push, Fridays 7 pm IST| PUSH[Browser push services]
  C -->|base64 in, base64 out, nothing stored| GPU[Try-on Space: FASHN VTON, ZeroGPU]
  C -->|/actuator/prometheus, OTLP traces| OBS[Prometheus / Grafana]
```

## What it does, and the design behind it

| Area | How |
|---|---|
| Edge trust | Only the Worker can call the Core: every request is signed `HMAC-SHA256(t, method, path, sha256(body))`, checked in constant time with a 60 s window (`EdgeFilter`). Body limit 16 KB (3.5 MB for a try-on photo). |
| Rate limits | Token buckets per buyer address and endpoint (Bucket4j) in a bounded Caffeine cache; try-on gets 3 per 10 minutes. The address is taken from the Worker only when the call is signed. |
| Catalogue | Immutable snapshot swapped atomically; refreshed from a URL with ETag every 5 minutes, so a listing added on /admin reaches the Core without a redeploy. Version = first 12 hex of SHA-256 of the file, the same number the Worker stamps at build time. |
| Pricing and quotes | `QuoteEngine` is a pure function (clock passed in). The shop rules come from `contracts/commerce.json`, written from the TypeScript config by `npm run contracts`; CI fails if it is stale. `contracts/vectors/quote.json` holds carts both languages must price to the rupee. |
| Strangler rollout | Step 1 (`CORE_SHADOW=1`): the Worker answers quotes, the Core prices the same bag in the background, and differences are logged as `quote_shadow`. Step 2 (`CORE_CHECKOUT=1`): the Core places orders. |
| Checkout | Same steps and rows as `placeOrder` in TypeScript. The Worker keeps the idempotency key and derives the order id from it, so a retry after a timeout finds the order the Core already made. Holds and sales are decided inside Postgres functions with advisory locks, so the Worker and the Core can never sell one piece twice between them. Before sending an order the Worker pings the Core (800 ms); if it is asleep the Worker places the order itself, since nothing was sent. |
| Customer data | AES-256-GCM sealing and HMAC phone lookups, byte-compatible with the Worker (`contracts/vectors/pii.json`). |
| Fit Studio | Body from height and weight (linear fits to size charts), compared with each piece's own flat measurements; flaws placed on the body from the listing. Java is the source: `contracts/vectors/fit.json` is written by the Java tests, and the Worker's fallback (`src/lib/fit.ts`) must match all 760+ cases. |
| Drop alerts | `drop_alerts` (migration 010) keeps only a browser push address and sizes. Fridays at 7 pm IST a scheduled job pushes on virtual threads, 16 at a time, with VAPID (ES256, plain JCA, empty body so nothing to encrypt). Push hosts are allow-listed (no SSRF); gone browsers are deleted. |
| Photo try-on | Optional. The photo stays in memory for one call and is wiped; a shop-wide daily cap protects the free GPU quota. The Space (`tryon-space/`) gets base64 text, so it never writes a file. The picture is labelled as not showing the flaw. |
| Observability | Request ids from the Worker on every log line, one access line per call (never bodies), Micrometer counters (`snagzo.fit`, `snagzo.quote`, `snagzo.checkout`, `snagzo.alerts`, `snagzo.tryon`), Prometheus on port 8081, OpenTelemetry traces joined from the Worker's `traceparent`. |
| Architecture rules | ArchUnit: domain packages never depend on the web layer, the fit engine never touches money or orders, engines stay free of Spring and SQL. |

## Run it

```bash
cd core-service
mvn spring-boot:run                     # fit and quotes work with no settings; checkout says "not set up"
mvn verify                              # every test; with Docker running it starts its own Postgres 16 (Testcontainers)
SNAGZO_TEST_DATABASE_URL='jdbc:postgresql://localhost:5432/snagzo_core_it?user=postgres' mvn verify   # or use a Postgres you already have
docker build -f core-service/Dockerfile -t snagzo-core .   # from the repository root
```

## Settings (all from the host's environment; never commit them)

| Variable | What |
|---|---|
| `SNAGZO_EDGE_SECRET` | 32+ random characters; the same value as `CORE_EDGE_SECRET` on the Worker. Required in production (`SNAGZO_REQUIRE_EDGE=true`, set in the image). |
| `SNAGZO_CATALOG_URL` | Optional: `https://raw.githubusercontent.com/Tejas-Acharya-16/Snagzo/main/src/data/products.json` |
| `SNAGZO_DATABASE_URL`, `_USER`, `_PASSWORD` | Supabase pooler JDBC URL, for checkout and alerts |
| `PII_KEY`, `PII_HASH_KEY`, `PII_KEY_PREVIOUS` | The storefront's keys (checkout refuses to run without them) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | For online payment orders |
| `SNAGZO_VAPID_PUBLIC`, `SNAGZO_VAPID_PRIVATE` | Drop alerts; the public key also goes to the Worker as `VAPID_PUBLIC_KEY` |
| `SNAGZO_TRYON_URL`, `SNAGZO_TRYON_SECRET`, `SNAGZO_HF_TOKEN`, `SNAGZO_TRYON_DAILY_CAP` | Photo try-on |
| `TRACING_SAMPLE`, `OTLP_TRACES_URL` | Optional tracing export (for example Grafana Cloud's free tier) |

On the Worker (Cloudflare secrets/vars): `CORE_URL`, `CORE_EDGE_SECRET`, then `CORE_SHADOW=1`, later `CORE_CHECKOUT=1`,
`VAPID_PUBLIC_KEY`, `TRYON_ON=1`. Each switch is off until set, and turning one off goes back to the Worker at once.

## Free hosting

| Host | Fits | Watch out |
|---|---|---|
| Oracle Cloud Always Free (Arm VM) | Always on, plenty of memory; run the image with Docker behind Caddy for HTTPS | Card and phone to sign up; "out of capacity" is common; idle VMs can be reclaimed |
| Render free web service | No card; deploy the Dockerfile | Sleeps after 15 minutes, about a minute to wake; the Worker falls back meanwhile |

Prices and limits change; check the host's own page before choosing.
