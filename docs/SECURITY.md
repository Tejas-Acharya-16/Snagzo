# Security and ship check

Checked on 15 Dec 2026 (support chat, payment-conflict rows and the dependency line updated 18 Dec 2026) against the production build (`npm run build && npm start`) on a local machine. Re-run it before launch and after any change that adds a server route, a form, payments, accounts or uploads.

## What the app is

A storefront with a real checkout. Pages are built ahead of time. Server routes take a bag, an address and a code, hold pieces, create a Razorpay order or a cash-on-delivery order, and confirm payments. Orders, holds and referral codes live in Supabase. No accounts or logins, no uploads, no AI feature. Updated 15 Dec 2026 for the checkout.

## Ten lines

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1 | Secrets in code, history, bundle | PASS | No `.env` files; secrets only as Cloudflare secrets (`wrangler.jsonc` has none). `src/lib/server/*` imports `server-only`, so the Razorpay secret and Supabase service key cannot be bundled for the browser. Only `RAZORPAY_KEY_ID` (public by design) reaches the browser, inside the checkout response. |
| 2 | Buyer B reads buyer A's order | PASS | Order ids are 16 random characters (about 80 bits). `/api/order/[id]` returns no phone, email or street address (unit test checks this). |
| 3 | Tables readable with the public key | PASS (by design, verify on your project) | `001_init.sql` turns row level security on for every table with no policies, and revokes the functions from `anon`/`authenticated`. Only the service role key (server) can read or write. Re-check in Supabase > Advisors after setup. |
| 4 | Missing, wrong-type or huge input | PASS | Every route reads at most 16 KB of JSON and checks it with zod: ids pattern and max 10, Indian mobile, 6-digit pincode, state from the list, no `< > { }` in text. Address bar filters and localStorage are whitelisted/sanitised (unit and e2e tests). |
| 5 | Repeated calls | PASS (best effort; spoofing hole fixed 18 Dec) | The 15 Dec limiter keyed on the first `x-forwarded-for` entry, which the visitor controls, so a new fake address per request dodged it and filled memory. Fixed: it uses `cf-connecting-ip`, then the last forwarded hop, and the table is capped (3 unit tests). Details of the original limits: Per-IP limits per minute on quote, checkout, verify and order routes. On Workers each instance counts separately; add a Cloudflare rate-limiting rule for `/api/checkout` after launch. |
| 6 | Forced errors and headers | PASS | Plain 404s, no stack traces; errors return short messages. CSP `default-src 'self'` with only Razorpay's checkout hosts added, `frame-ancestors 'none'`, HSTS, nosniff, X-Frame-Options DENY; checked by e2e and on the Workers build. POST routes refuse other origins. |
| 7 | Fake or repeated payment events | PASS | Paid only if HMAC-SHA256 of `<our razorpay order id>|<payment id>` matches with the key secret (timing-safe compare), or the webhook body's HMAC matches the webhook secret. Amounts are computed on the server from the catalogue; the browser's numbers are ignored (e2e). `mark_paid` is idempotent: browser + webhook count once (unit test). Demo payments only exist in test mode. |
| 8 | Uploads | N/A | No uploads on the site. Photo script runs on the owner's computer and strips GPS. |
| 9 | Prompt injection | PASS (fixed tests; real model untested) | The support chat model has no tools and no customer data. Customer text is masked (cards, phones, emails, order numbers) before the call, forged assistant turns are dropped, 8 injection patterns get a fixed refusal with no model call, and replies with outside links or refund promises are dropped for a fixed answer. 52 unit tests and 6 browser tests cover it. NOT tested: how a real model behaves with a real key; run the red-team list in `docs/SUPPORT_CHAT.md` once. |
| 10 | Preview deploy reads production data | PASS (process) | Test mode uses an in-memory store, never Supabase. `cf:deploy` refuses to deploy test mode. Use Razorpay test keys on any non-production deploy. |

## Extra checks for this shop

| Check | Verdict | Evidence |
|---|---|---|
| Phone photos leak the owner's home location | PASS | `npm run photos` strips all metadata. Tested with a photo carrying fake GPS EXIF: output has 0 bytes of EXIF. |
| The WhatsApp message can be changed by a visitor | PASS | The message is built only from catalogue data (`orderMessage()`); no free text goes in. Number is validated as 10 to 15 digits or no link is shown (unit test). |
| JSON-LD script injection | PASS | `<` is escaped as `<` before it goes into the `<script>` tag. |
| Third-party requests (tracking, fonts, CDNs) | PASS | While browsing, e2e sees requests only to the site itself. Razorpay's script loads only when the buyer presses Pay with live keys. |
| Two buyers, one piece | PASS (after fix, 18 Dec) | The 15 Dec version FAILED one case: a hold that ran out during payment let a second buyer in, and both orders became "paid". `supabase/migrations/002_harden_holds.sql` fixes it (first payment wins, the other is flagged `needs_refund`). Tested on a real Postgres 16: 4 SQL tests, plus 4,800 simultaneous hold attempts from 8 connections with no double hold and no deadlock; removing the lock or the lock order makes the tests fail. Memory-store unit tests mirror the rules. |
| Order lookup guessing | PASS (best effort) | Needs order number and phone; 6 tries a minute per IP on the instance; same answer for a wrong phone and a missing order; constant-time phone compare; no address or phone in the reply. The per-IP counter is per Workers instance, so add a Cloudflare rate-limit rule on `/api/support/*` (see `docs/SUPPORT_CHAT.md`). |
| Coupon abuse | PASS | First-order coupons and referral codes checked on the server against paid orders for that phone; own referral code refused; one code per order (unit tests). |
| Dependency vulnerabilities | 4 MODERATE, build tool only (18 Dec) | `npm audit --omit=dev` reports one advisory chain: terser inside OpenNext's build tooling (source-map text can leak into build output). It was clean on 15 Dec, so it is a new advisory; no dependency was added. It is not in the code that serves buyers. The audit's fix downgrades `@opennextjs/cloudflare` to 0.2.1, a breaking change, so it is not applied. Watch for an upstream release and re-run before launch. |
| Sample pieces indexed by Google | PASS | Sample product pages and the shop are `noindex` while samples show; the sitemap leaves them out. |
| Accessibility | PASS | axe (WCAG 2.1 A/AA) finds no serious or critical issues on 8 pages at 390 px and 1360 px. Skip link is the first Tab stop. |

## Does it look AI-made? (checked at 390 px)

| Tell | Present? |
|---|---|
| Purple gradients, glow, glass | No. Flat ink, lime and paper. |
| Three equal feature cards | No. Rules are a list; the hero proof is a short list. |
| Emoji headings | No. |
| Default font | No. Archivo condensed + Instrument Sans, self-hosted. |
| "It is not X, it is Y" copy | No. |
| Invented testimonials or numbers | No. Reviews section shows an honest empty state until real, consented reviews exist. |
| No real product screen | Partly. Sample pieces are illustrations, clearly stamped "Sample". Real photos replace them at the first drop. |
| Default favicon or title | No. Custom stitched-Z icon and page titles. |
| No 404, empty or error states | No. 404, empty shop filter, empty bag, blocked storage all handled. |

## Performance (local, production build)

Home: about 300 KB transferred in total (181 KB is Next.js and React), fonts 79 KB, LCP under 0.2 s locally, layout shift 0.000. Shop and product pages are similar. Fonts were cut from 216 KB to 79 KB (see `src/app/fonts.css`).

## Added on 19 Dec (order events, idempotency, resilience, encryption)

Checked with the same probes as above plus new tests (`tests/events.test.ts`, `tests/resilience.test.ts`, `tests/pii.test.ts`, `supabase/tests/05` to `07`):

| Check | Result | Evidence |
|---|---|---|
| Customer details readable from a database dump | No, with PII_KEY set | `pii.test.ts`: the body sent to Supabase holds no phone, name or address; sealed values do not open on another row, after tampering or with another key |
| Phone lookups leak the number | No | HMAC-SHA256 with a separate key; same number written differently gives the same hash |
| Events or queue messages carry contact details | No | `05_events.sql` and `events.test.ts` assert it |
| Edited order history goes unnoticed | No | `verify_order_chain` and `verifyChain` both catch an edited, removed or relinked event |
| Double tap or retry places two orders | No | Idempotency key tests: same key returns the same order; a different body is refused |
| A slow database hangs every request | No | 8 s timeout, breaker opens after 5 failures; `resilience.test.ts` |
| An error page shows internals | No | `api()` returns a 503 with only a message and the request id |
| New database functions callable with the public key | No | Every function in 004 and 005 has `revoke all ... from public, anon, authenticated`; RLS on every new table |
| Health check exposes secrets or loads the database | No | Shows only which parts are set up and breaker states; test checks no key/secret/token text |
| Leaked keys in the repo | Scanned | gitleaks job in CI; local scan of source and browser bundle found none |

## Not tested

- Real Razorpay (test or live keys) and a real Supabase project: the code follows Razorpay's documented flow and the SQL was written for Postgres, but neither ran against the real services here. Do a full run with Razorpay test keys on the real site before launch.
- The live site on Cloudflare and snagzo.in (not deployed). The Workers build was run locally with `opennextjs-cloudflare preview`: pages, headers and API routes answered.
- Real phones (only Chrome at phone and laptop sizes).
- Real product photos and their page weight.
- Anything that comes later: payments, accounts, an admin, analytics. Each needs this check again.

## Known trade-offs

The per-IP limit counts inside one Workers instance only; a determined client spreads across instances. Put a Cloudflare rate-limiting rule in front of `/api/checkout`, `/api/support/*` and `/api/payment/verify`.

The CSP allows `'unsafe-inline'` for scripts and styles because Next.js emits inline bootstrap scripts. The site has no user-generated HTML, so the risk is low. Moving to nonces is on the roadmap`.
