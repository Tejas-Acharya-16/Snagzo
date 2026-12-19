# Architecture

The full design (order events, idempotency, circuit breakers, encryption, capacity) is in `docs/SYSTEM_DESIGN.md`. This page is the short map of the pages and routes.

```
Phone browser
  │ pages built ahead of time (static), served by Cloudflare Workers (OpenNext)
  ▼
Next.js App Router
  ├─ src/data/products.json ─► zod schema ─► build fails on a bad listing
  ├─ src/lib/pricing.ts        grade range + chosen % ─► price ending in 9 (rounded down)
  ├─ src/lib/cart.ts           buy-3 offer, coupons, referral, delivery, COD fee (same code in browser and server)
  └─ API routes (server, never trust the browser)
       /api/quote              server's price for a bag (+ which payment methods are open)
       /api/checkout           validate address ─► hold pieces 15 min (all or nothing) ─► Razorpay order or COD order
       /api/payment/verify     check Razorpay signature against OUR order ─► paid, pieces sold, referral code
       /api/webhooks/razorpay  same result if the buyer closed the tab (signature checked, safe to repeat)
       /api/stock              sold or being-paid pieces, so pages can say "just sold"
       /api/order/[id]         order page data without phone or street address
       /api/review             a buyer's review, saved for approval
       /api/support(/order)    AI help chat (no tools) and order tracking with order number + phone
       /api/health             for uptime monitors; never touches the database
  ▼
Supabase Postgres (RLS on, server key only): orders (contact details sealed), piece_holds, sold_pieces,
  referral_codes, referral_uses, reviews, order_events (outbox, hash-chained), event_receipts, idempotency_keys
Worker cron (every minute) ─► Cloudflare Queue ─► consumer ─► owner alert
Razorpay: UPI, cards, netbanking; bank offers via Razorpay Offers when set up
```

## Why this shape
One-of-a-kind pieces mean the only hard problem is "two people pay for the same piece". The hold is taken in the database with a lock before the payment starts, and released after 15 minutes if unpaid. Everything else is static and cheap to serve, so the free Cloudflare plan is enough at launch.

## Pages
| Route | What |
|---|---|
| `/` | Banner, men and women categories, shop by budget, just in, how it is this cheap, promises, story, reviews, FAQ |
| `/shop` | All pieces, filters for flaw, type, size, sort, sold; filters live in the address so a filtered rack can be shared |
| `/p/[id]` | Swipe gallery (clean first photo), price and saving, 30-day lowest price, size, flaw box (inside/outside, close-ups), Add to bag, Buy now, trust row, measurements, details, more like this |
| `/grades` | Grade rules, cm ruler, what the percentage applies to |
| `/about` | Story and promises (DRAFT) |
| `/men`, `/women`, `/shop` | Collections with category chips, flaw, size, budget, sort |
| `/bag` | Pieces, price details, offers nudges, checkout |
| `/checkout` | Address, coupon or referral code, payment method, summary, pay |
| `/order?id=` | Order status, items, referral code to share |
| `/offers`, `/refer` | Offers and refer-and-earn terms (drafts) |
| `/policies/[slug]` | Shipping, returns, privacy, terms, complaints (DRAFTS) |

## Data flow for a new piece
Phone photos ► `npm run photos` (rotate, strip GPS, pad to 1200x1500, WebP) ► `tools/listing-maker.html` (pins, details, grade, JSON) ► `products.json` ► `npm run validate` ► `npm run check` ► deploy.

## Security
Static output, strict headers and CSP in `next.config.mjs`, no third-party requests, no input reaches a server. Details and evidence in `docs/SECURITY.md`.

## Tests
- Unit (vitest, `tests/`): pricing, catalogue rules, bag sanitising, WhatsApp links, lens maths, policies.
- Browser (Playwright, `e2e/`): three projects. `preview` runs the real build (headers, 404s, filters, no third-party requests, axe at two sizes). `ordering` runs a test build with ordering open (bag, totals, WhatsApp message, tampered storage). `tools` runs the listing maker end to end.
