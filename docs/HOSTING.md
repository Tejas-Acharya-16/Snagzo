# Hosting Snagzo

Everything runs on free plans. The only yearly cost is the snagzo.in renewal. Accounts, payment cards and secrets
belong to the owner: nobody pastes a key or password into a chat, a file in this repo, or an issue.

| Part | Where | Address | Cost |
|---|---|---|---|
| DNS | Cloudflare (free plan); the domain stays at its current registrar | | ₹0 |
| Storefront | Cloudflare Workers, Queues and cron | `snagzo.in`, `www.snagzo.in` | ₹0 |
| Database | Supabase free plan, Mumbai (`ap-south-1`) | | ₹0 |
| Back office | Google Cloud Run, Mumbai (`asia-south1`), scales to zero | the `*.run.app` address it gets | ₹0 within the free tier; a billing account (card) is required |
| Email | Zoho Mail Forever Free (inbox to read and reply) or Cloudflare Email Routing (forward to Gmail) | `hello@snagzo.in`, `support@snagzo.in` | ₹0 |

Do the steps in order. Each one can be checked before the next.

## 1. DNS on Cloudflare

Until a domain is bought, the store runs free at `https://snagzo.snagzoindia.workers.dev` (the account's
workers.dev subdomain is `snagzoindia`; `site.url` in `src/config/site.ts` points there). The steps below are for
when snagzo.in is bought; then change `site.url` back to it.

1. Create a Cloudflare account and add the site `snagzo.in` (free plan).
2. Cloudflare copies the current DNS records. Before going on, check the mail records (MX, and TXT records for SPF,
   DKIM and site verification) came across, or email to the domain stops.
3. At the registrar where snagzo.in was bought, replace the nameservers with the two Cloudflare shows. It can take a
   few hours; Cloudflare emails when the site is active.

## 2. Database (Supabase)

1. Create a project named `snagzo` in **Mumbai (ap-south-1)**. Keep the database password in a password manager.
2. Apply `supabase/migrations/001` to `006` in number order (SQL editor, or the Supabase connector with the owner's
   yes). Check: `select verify_order_chain('x')` runs, and the table list shows `orders`, `order_events`, `reviews`.
3. Free projects pause after a week with no activity. The storefront's every-minute job keeps it awake once it is live.

## 3. Storefront (Cloudflare Workers)

Follow section 3 of the owner's go-live notes, in short:

```bash
npm install
npx wrangler login                                  # the owner signs in in the browser
npx wrangler queues create snagzo-order-events
npx wrangler queues create snagzo-order-events-dlq
npm run cf:deploy
```

Then in the Cloudflare dashboard: Workers & Pages > snagzo > Settings > Domains & Routes: add `snagzo.in` and
`www.snagzo.in`. Variables and Secrets (type Secret): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PII_KEY`,
`PII_HASH_KEY`, and the Razorpay keys once the account is activated. The site stays in preview mode (samples,
ordering closed) until real pieces and payments are ready, so it is safe to put online first.

**Or deploy from the dashboard, with no API token to handle.** Cloudflare can build straight from this GitHub repo
(Workers Builds, free: 3,000 build minutes a month). Workers & Pages > Create > Import a repository > pick
`Snagzo` (this installs Cloudflare's GitHub app on the repo, which the owner approves). Settings:

| Field | Value |
|---|---|
| Project name | `snagzo` (must match `name` in `wrangler.jsonc`) |
| Build command | `npm run cf:build` |
| Deploy command | `npx wrangler deploy` |
| Preview command (Settings > Builds > Previews) | `npx wrangler versions upload` |
| Production branch | `main` |

Create the two queues first (Storage & Databases > Queues > Create: `snagzo-order-events` and
`snagzo-order-events-dlq`), or the first deploy stops at the queue binding. After that every merge to `main`
deploys, and every other branch gets a preview address. Keep the preview command as `versions upload`: the newer
`wrangler preview` asks for a separate preview config (its own rate-limit namespaces) and fails without one.
`next.config.mjs` refuses to build test mode when `WORKERS_CI` is set, so a test build can't go live.

Later deploys: GitHub > Actions > deploy > Run workflow. It needs the repository secrets `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`, which the owner adds under Settings > Secrets and variables > Actions.

Check: `https://snagzo.in/api/health` answers `ok`.

## 4. Back office (Cloud Run)

In the Google Cloud console, create a project (for example `snagzo-ops`) and link a billing account. Open **Cloud
Shell** (the terminal icon at the top of the console) and run, once:

```bash
git clone https://github.com/Tejas-Acharya-16/Snagzo.git && cd Snagzo
PROJECT=$(gcloud config get-value project)
PN=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
gcloud artifacts repositories create snagzo --repository-format=docker --location=asia-south1

# Builds and Cloud Run both use the default compute service account on new projects.
for role in run.admin iam.serviceAccountUser artifactregistry.writer logging.logWriter secretmanager.secretAccessor; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$PN-compute@developer.gserviceaccount.com" \
    --role="roles/$role" --condition=None >/dev/null
done
```

Secrets: type each value yourself when asked. Nothing is echoed, saved to a file, or shown again.

```bash
openssl rand -base64 32          # a value for ops-jwt-secret
pip3 install --user --quiet bcrypt
python3 -c "import bcrypt,getpass;print(bcrypt.hashpw(getpass.getpass('Owner password: ').encode(),bcrypt.gensalt(12)).decode())"

for s in ops-database-url ops-database-user ops-database-password ops-jwt-secret ops-owner-email ops-owner-password-hash pii-key pii-hash-key; do
  read -rsp "$s: " v; echo
  printf '%s' "$v" | gcloud secrets create "$s" --data-file=- --replication-policy=automatic
done
```

| Secret | Value |
|---|---|
| `ops-database-url` | Supabase > Connect > **Session pooler**, written as JDBC: `jdbc:postgresql://<pooler host>:5432/postgres?sslmode=require` (the pooler works over IPv4, which Cloud Run uses) |
| `ops-database-user` | The pooler user, `postgres.<project ref>` |
| `ops-database-password` | The Supabase database password |
| `ops-jwt-secret` | The `openssl` output above |
| `ops-owner-email`, `ops-owner-password-hash` | The owner's sign-in email and the bcrypt hash printed above |
| `pii-key`, `pii-hash-key` | **The same two keys the storefront uses**, so the back office can read addresses |

Deploy (and every later update):

```bash
gcloud builds submit --config deploy/cloudrun/cloudbuild.yaml
```

The last lines print the service address, `https://snagzo-ops-….a.run.app`. Open it and sign in as the owner. Check:
`<address>/actuator/health` answers `{"status":"UP"}`.

How it behaves: with no visitors Cloud Run runs nothing and costs nothing. The first visit after a quiet spell takes
a few seconds while the JVM starts. The dashboard reads any order events it has not counted yet before it answers,
so numbers are current even though the background job only runs while an instance is up.

## 5. Email

Pick one:

- **Zoho Mail Forever Free**: a real inbox for up to five people on snagzo.in, read and reply on the web or the Zoho
  Mail app. Sign up for the free plan with the domain, then add the MX, SPF and DKIM records Zoho shows in
  Cloudflare DNS. Best for answering customers as `support@snagzo.in`.
- **Cloudflare Email Routing**: free forwarding of `hello@` and `support@` to an existing Gmail. Turn it on in
  Cloudflare > Email > Email Routing; it adds its own records. Receiving only; replies come from the Gmail address
  unless Gmail's "Send mail as" is set up.

Only one service can receive mail for the domain at a time (the MX records decide). If Google Workspace was set up
on snagzo.in and will not be paid for, remove its MX records when switching.

## 6. After it is up

- Uptime check (for example UptimeRobot, free) on `https://snagzo.in/api/health`.
- Google Search Console: add `snagzo.in` and submit `https://snagzo.in/sitemap.xml` (see `docs/SEO.md`).
- Payments stay off until Razorpay activation, real pieces, and `npm run launch-check` says Ready.
