# Rules for working on the Snagzo site

Read this before changing anything. Then read `docs/SYSTEM_DESIGN.md` and `docs/DESIGN.md`. The owner's copy also has `private/docs/PRD.md` and `private/docs/DECISIONS.md` (not in the public repo).

## What this is
A storefront for one-of-a-kind branded clothes with a graded flaw. Next.js App Router, React, TypeScript strict, zod, hand-written CSS (no Tailwind), self-hosted fonts. Hosted on Cloudflare Workers (OpenNext). Checkout with Razorpay and cash on delivery; orders, stock holds and referrals in Supabase. Owner: Tejas.

## Never
- Never invent reviews, ratings, customer counts, sales numbers, brand partnerships or press. Reviews only from `src/data/reviews.json` with `"consented": true`.
- Never claim Snagzo is affiliated with, authorised by or partnered with any brand. Brand names only say what a piece is.
- Never add countdown timers, fake stock counts, "X people are viewing", pre-ticked boxes or any other dark pattern. These are restricted under Indian e-commerce rules and against the brand.
- Never put secrets in the repo. Never ask the owner to paste a key or password into a chat.
- Never commit anything from `private/` (business notes). It is git-ignored; keep it that way.
- Never add a third-party script, font, pixel or analytics without the owner's yes and a consent banner; the CSP blocks them anyway.
- The one analytics on the site is the owner-approved (25 Dec 2026) first-party visit count for /admin: same-origin beacon, no cookies, nothing on the device, daily-salted hash deleted after two days, GPC/DNT respected, described on the privacy page. Keep it that way; anything more needs his yes and a consent banner.
- Never change the pricing rule without the owner's yes: small flaw 70 to 80, medium 75 to 80, large 80 to 90 percent off the tag; the owner picks the exact percent per piece; price rounds DOWN to end in 9 so the buyer always gets at least the stated discount. Owner's call (25 Dec 2026): a listing may instead have a set `price` with `mrp` and `off` null; it then shows no tag price, no discount and no 30-day line.
- Never trust the browser for money: the server recomputes every price, offer and coupon from the catalogue and config. Payment is only "paid" after the Razorpay signature or webhook signature checks out.
- The first photo of a listing is always the clean piece. The flaw is shown later in the gallery and in the flaw box before the buy buttons. Never hide a flaw.
- Never show a bank offer that is not actually set up.
- Made-up (AI) model pictures only on banners and on sample listings. No "AI-generated" badges on the page (owner's call, 18 Dec), but sample listings always say "Sample listing. Not for sale." A real listing uses real photos of the real piece and its real flaw. Owner's call (25 Dec): a real listing may also show AI model photos of that exact piece to show the fit, if they keep its colours, pattern and buttons, never show or hide a flaw, and the listing note says which photos are AI.
- Brand names on real listings only for brands actually in stock, from the label photo. Never a brand logo, and never a logo drawn or generated onto clothes: the real label photo is how a piece shows its brand.
- 360° frames stay under 120 KB each and load only after the page (or when the buyer opens the view). Photo 1 stays the clean model photo; cards never load turn frames.
- Never make a flaw look bigger or smaller than it is: rings tight to the flaw, real size stated, "where it is" shown on photo 1.
- "Fix it before we ship" is always opt-in (never pre-ticked), priced by the server from `src/config/fixes.ts`, and only offered for fixes the owner can really do.
- Never change a listed piece's price. If the owner insists, record the change, because the 30-day lowest price line on product pages must stay true.
- Never list a real piece without a brand-label photo and a size on every flaw note (`npm run validate` enforces this).
- Never deploy, push or change Cloudflare, Supabase, Razorpay, GitHub or domain settings without the owner's explicit yes. Secrets live only in Cloudflare secrets.

## Always
- Keep the design system in `docs/DESIGN.md`: ink #0D100E, lime #C8F135, paper #F3F4EF, stone #E5E8DE, flaw red #D92D20 (only for marking flaws); Archivo condensed for headings, Instrument Sans for text; dashed lines mean stitches and flaws. No gradients, glass, glow, emoji, eyebrow labels in caps, or three identical feature cards.
- Write copy in plain, short sentences from the buyer's side. Sentence case. Buttons say what happens.
- Every new page: works at 390 px wide, keyboard reachable, visible focus, no layout shift, a real empty state.
- Treat anything from the address bar or localStorage as untrusted.
- After a change: `npm run check` must pass. Add or update a test for any behaviour change.
- Work in small vertical slices: one change, test it, review it, commit it with a clear message.
- Log any non-obvious choice in `private/docs/DECISIONS.md` (owner's copy) and, if it is technical, in `docs/SYSTEM_DESIGN.md`.
- Owner decisions (prices, policies, shipping, story text) are drafts until the owner approves them. Mark them so.

## Admin page (/admin)
- The owner's page on the storefront: products, stock, orders, dashboard. Setup and design in `docs/ADMIN.md`.
- Only Supabase Auth users listed in the `admins` table get in; every admin route checks that on the server. Never add another way in.
- Listings saved there become a commit to products.json on main (the same rules as `npm run validate`, in `src/lib/listingRules.ts`). Private stock counts stay in the database, never in the repository.

## Back office (ops-service, ops-web)
- `ops-service/` is Spring Boot (Java 21). It owns only the `ops_*` tables (Flyway). Shop tables change only through `supabase/migrations`.
- It changes an order only by moving its status along `FulfilmentAction`, with a compare-and-set. It never changes prices, items or payments.
- The AI there drafts text only: the grade rule sets the discount range, and a person approves every review and listing.
- Encryption, event hashes and pricing must match `contracts/vectors` in both languages (`npm run contracts` rewrites them; both test suites read them).
- Checks: `cd ops-service && mvn verify` (needs Docker for Testcontainers), `cd ops-web && npm run check`, `docker compose --profile demo up --build`.

## Commerce Core (core-service)
- Spring Boot (Java 21) behind the Worker. Only signed calls from the Worker reach it. Every Worker call to it has a working fallback; never make the store depend on the Core being awake.
- Shop rules come from the TypeScript config through `npm run contracts` (contracts/commerce.json). Change the config, run the script, commit both. Fit Studio's source is Java: change `FitEngine`/`FlawPlacer`, run `mvn test -Dsnagzo.writeFitVectors=true`, then make `src/lib/fit.ts` match.
- Height, weight and try-on photos are never stored or logged, on either side. Try-on runs only after the buyer ticks consent; its picture always says it does not show the flaw.
- Switches (`CORE_SHADOW`, `CORE_CHECKOUT`, `TRYON_ON`, `VAPID_PUBLIC_KEY`) are the owner's to turn on.
- Checks: `cd core-service && mvn verify` (the Postgres tests start their own database with Testcontainers when Docker runs, or use `SNAGZO_TEST_DATABASE_URL`).

## Commands
`npm run dev`, `npm run check`, `npm run validate`, `npm run launch-check`, `npm run photos -- <id> <files>`, `npm run spin -- <id> <photos in turn order>`.

## Test mode
`NEXT_PUBLIC_SNAGZO_TEST=1` (or `npm run demo`) opens ordering with sample pieces, test payments and an in-memory store, only for local use and the browser tests. It is built into `.next-test`. `npm run cf:deploy` refuses to deploy with it.
