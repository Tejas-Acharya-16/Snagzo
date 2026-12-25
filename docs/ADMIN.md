# Admin page (/admin)

The owner's private page on the shop: add and edit pieces, switch sizes to sold out, keep private stock counts,
pack and ship orders, and see visitors, orders and sales. It works on a phone.

## How it works

```mermaid
flowchart LR
  O[Owner's phone] -->|sign in| A["/admin (Worker)"]
  A -->|password check| SA[Supabase Auth]
  A -->|admins table, service role| DB[(Supabase Postgres)]
  A -->|one commit: products.json + photos| GH[GitHub main]
  GH -->|Workers Builds, about 2 min| SITE[Live shop]
  V[Shopper's browser] -->|"/api/v (no cookies)"| A
  A -->|record_view| DB
```

| Part | How |
|---|---|
| Who gets in | Supabase Auth email and password. Signed in is not enough: the user must be in the `admins` table, checked on the server on every admin page and API call. Tokens live only in httpOnly, Secure, SameSite=Strict `__Host-` cookies; POSTs must come from our own pages; sign-in is rate limited (RL_ADMIN, 10 a minute). Wrong password and "not an admin" get the same answer. |
| Products | The shop's pages are built ahead of time from `src/data/products.json`, so a save is one Git commit (new products.json plus photos) through the GitHub API, fast-forward only; if someone pushed meanwhile it starts again on top of their change. Workers Builds deploys it. If the build fails, the old site stays up. The page then asks the running site every 10 seconds whether it has the change (`/api/admin/live`). |
| Listing rules | The same rules as `npm run validate` (`src/lib/listingRules.ts`), checked before anything is committed. A listed piece's price can only go down and its tag price never changes, because product pages promise the lowest price of the last 30 days. Sizes are never removed, only marked sold out. |
| Photos | Made ready in the browser: turned upright, padded (never cropped) to 1200 x 1500 on the stone colour, WebP (JPEG on Safari) under 700 KB. Redrawing drops all metadata, including GPS. The server checks the file type and size again. |
| Sizes | One model, many sizes: each size is its own listing (own id, own sold-out switch), tied by `group`; photos live in the first size's folder (`photosFrom`). |
| Private counts | `stock_counts` in the database only, never in the public repository. A placed order takes one off (trigger); a size is only sold out when the owner says so. |
| Orders | Newest 200 past checkout, contact details opened with PII_KEY. Pack, ship (courier and tracking), deliver, refunded: the same steps as the back office, as a compare-and-set in `admin_move_order`. |
| Visitors | `components/ViewBeacon.tsx` sends `/api/v` the page and referrer. The Worker drops bots, link previews, GPC and Do Not Track, and sends the database sha256(address + browser). The database salts it with a random value made each day and deleted after two days, so a visitor counts once a day and can't be followed across days. No cookies, nothing on the device, no third party. Raw rows are kept 400 days. |
| Drop-off funnel | `lib/funnel.ts` sends `/api/v` a step name (bag_add, pay_click, pay_closed, pay_failed, area_blocked) with the same hashing, into `funnel_steps` (009_funnel.sql). `admin_funnel` counts each step once per visitor per day; checkout opens and piece views come from page views, placed orders from `orders`. |
| Dashboard | `admin_dashboard(from, to)`: visitors (once a day each), views, orders, sales, paid online vs COD, visitors who ordered, devices, top pieces viewed and ordered, referrers, top pages, a day-by-day chart, and sizes down to 2 or fewer. |
| Test mode | `npm run demo` signs in as `owner@snagzo.test` / `test-owner-password`; saves stay in memory and are never committed, even if a GITHUB_TOKEN is in the environment. |

## Setup (owner, once)

1. **Your sign-in.** Supabase > project snagzo > Authentication > Users > Add user > Create new user. Use your email,
   type a long password you keep in your password manager, and tick Auto Confirm User. Nobody else sees this password.
2. **The tables.** Supabase > SQL Editor > New query. Paste `snagzo-admin-setup.sql` (migration 008 plus the line
   that makes your email an admin) and press Run. It is safe to run twice.
3. **Database secrets in Cloudflare** (also needed for orders). Workers & Pages > snagzo > Settings > Variables and
   Secrets > Add, type Secret: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (Supabase > Project Settings > API).
   Before ordering opens, also `PII_KEY` and `PII_HASH_KEY`, so customer details are stored encrypted.
4. **Saving products.** GitHub > Settings > Developer settings > Fine-grained tokens > Generate new token. Repository
   access: only `Tejas-Acharya-16/snagzo`. Permissions: Contents, Read and write. Expiry: 1 year. Add it in Cloudflare
   as the secret `GITHUB_TOKEN` (same place as step 3). When it expires, make a new one the same way.
5. Open `/admin` on the shop and sign in.

Optional: `GITHUB_REPO` and `GITHUB_BRANCH` (defaults `Tejas-Acharya-16/snagzo`, `main`), `SUPABASE_ANON_KEY`
(the sign-in uses the service key to name the project when it is missing; it never leaves the Worker).

## Limits

- A save shows on the shop about 2 minutes later. Sold-out is not instant: a shopper could order that size in those
  minutes (for "many" listings the order still goes through; refund or send a similar piece).
- Removed photos stay in the repository; they are just not listed.
- One admin role (owner). Packers use the back office (ops-service) when it is deployed.
