# Snagzo back office (ops-service)

The staff side of Snagzo: the owner and packers sign in, pack and ship orders, approve reviews, send referral
rewards and draft listings. Spring Boot on Java 21, with the React app in [`../ops-web`](../ops-web) served from the
same container.

It shares the storefront's Postgres (Supabase). The storefront's migrations own the shop tables; this service owns
only its `ops_*` tables, through Flyway, and changes an order only by moving its status forward.

```mermaid
flowchart LR
  P[Packer / owner] -->|React + Redux| OPS[ops-service, Spring Boot]
  OPS -->|JPA, JdbcClient| DB[(Supabase Postgres)]
  SHOP[Storefront Worker] -->|PostgREST| DB
  DB -->|trigger| EV[(order_events log)]
  EV -->|consumer group, committed offset| OPS
  OPS -->|ops_daily_sales read model| DB
  OPS -.->|optional, circuit breaker| AI[Gemini via Spring AI]
  PROM[Prometheus] -->|/actuator/prometheus :8081| OPS
```

## What it does

| Area | How |
|---|---|
| Fulfilment | `paid / cod_placed → packed → shipped → delivered`, `needs_refund → refunded`. A state machine (`FulfilmentAction`) says what is allowed; the write is a compare-and-set (`update … where status = :expected`), so two packers pressing "packed" at once give one change and one 409. Each step is audited and lands in the hash-chained order history. |
| Sign-in | BCrypt passwords, 15-minute JWT access tokens (HS256), 7-day refresh tokens in an httpOnly, SameSite=Strict cookie. Refresh tokens rotate on every use and are stored as SHA-256 hashes; reusing an old one revokes the whole family. Five wrong passwords lock the account for 15 minutes; logins are rate limited per IP. |
| Roles | `OWNER` sees everything. `PACKER` sees the order board and can pack, ship and deliver, nothing else. Enforced with method security and tested per endpoint. |
| Event consumer | Reads `order_events` in id order like a Kafka consumer group: the group's offset is a row in `ops_consumer_offsets`, locked per batch, and the read models and the new offset commit in one transaction. Several instances can run; only one consumes at a time and nothing is counted twice. Lag is a Prometheus gauge. |
| Read model (CQRS) | `ops_daily_sales`: orders, revenue by payment method, pieces and fulfilment counts per India-time day. The dashboard reads it instead of scanning orders. |
| Customer details | Opens the storefront's AES-256-GCM sealed contact details with the same key and the order id as associated data. Java and TypeScript are checked against the same vectors in [`../contracts/vectors`](../contracts/vectors). |
| AI (optional, off by default) | Spring AI `ChatClient` behind a Resilience4j circuit breaker. The listing helper drafts a title and description; the review check gives a second opinion. The AI never sets a price (the grade rule does), never approves anything, and a draft that drops the brand or claims a partnership is thrown away for the plain template. Points at Gemini's free tier through its OpenAI-compatible endpoint. |
| Observability | Request ids on every response and log line, ECS JSON logs, Micrometer metrics on a separate management port, health probes for Kubernetes, Grafana dashboard in [`../deploy/observability`](../deploy/observability). |

## Run it

With Docker (Postgres, the storefront migrations and this service):

```bash
cp deploy/.env.example .env      # from the repository root; fill in OPS_OWNER_EMAIL and OPS_OWNER_PASSWORD_HASH
docker compose up --build        # http://localhost:8080
docker compose --profile observability up --build   # adds Prometheus :9090 and Grafana :3001
```

Make the password hash with `htpasswd -bnBC 12 "" 'your long password' | tr -d ':\n'` and put it in single quotes in
`.env`. Never commit `.env`.

Without Docker, against a Postgres that already has `supabase/migrations` applied:

```bash
cd ops-service
DATABASE_URL=jdbc:postgresql://localhost:5432/snagzo OPS_OWNER_EMAIL=… OPS_OWNER_PASSWORD_HASH='…' \
OPS_COOKIE_SECURE=false mvn spring-boot:run
cd ../ops-web && npm install && npm run dev      # http://localhost:5174, calls the API on :8080
```

## Settings

| Variable | Needed | What |
|---|---|---|
| `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD` | yes | JDBC URL of the shop's Postgres (Supabase pooler in production) |
| `OPS_OWNER_EMAIL`, `OPS_OWNER_PASSWORD_HASH` | first start | Creates the owner when there are no users yet |
| `OPS_JWT_SECRET` | production | 32+ random bytes, base64. Without it every restart signs everyone out |
| `PII_KEY`, `PII_HASH_KEY`, `PII_KEY_PREVIOUS` | to see addresses | The storefront's keys. Without them contact details show as encrypted |
| `SNAGZO_AI_PROVIDER`, `SNAGZO_AI_KEY` | no | `openai` plus a key turns the AI on; `none` (default) keeps it off |
| `OPS_COOKIE_SECURE` | local only | `false` for plain-http local runs |

## API

Swagger UI at `/swagger-ui.html`, spec at `/v3/api-docs`. Errors are RFC 9457 problem details with a `requestId`.

| Method and path | Who |
|---|---|
| `POST /api/auth/login`, `/refresh`, `/logout`, `GET /api/auth/me` | anyone / signed in |
| `GET /api/orders?status=paid,cod_placed`, `GET /api/orders/{id}`, `POST /api/orders/{id}/actions` | owner, packer |
| `GET /api/dashboard` | owner |
| `GET /api/reviews`, `GET /api/reviews/{id}/check`, `POST /api/reviews/{id}/approve` and `/reject` | owner |
| `GET /api/referrals/pending`, `POST /api/referrals/{orderId}/reward-sent` | owner |
| `GET /api/ai/status`, `POST /api/ai/listing-draft` | owner |
| `GET /api/users`, `POST /api/users`, `POST /api/users/{id}/deactivate` | owner |

## Tests

`mvn verify` runs everything and fails under 70% line coverage (JaCoCo):

- **Unit:** state machine, JWT, review rules, listing assistant guardrails (with a mocked model).
- **Contract:** encryption, phone hashes, event hashes and all 100 pricing cases against the vectors the TypeScript
  tests also use.
- **Architecture (ArchUnit):** controllers never touch repositories, the crypto package is plain Java, no package
  cycles, only the AI package talks to the model.
- **Integration (Testcontainers, real Postgres 16):** the storefront's own migrations, then sign-in, lockout,
  refresh rotation and reuse detection, role checks, the full fulfilment flow with the chain verified in SQL, two
  packers racing on one order, the consumer building the read model, reviews and referral rewards.

## Deploy

The image is built from the repository root (`docker build -f ops-service/Dockerfile .`): Node builds the React
app, Maven builds the jar, and a JRE-only Alpine image runs it as a non-root user with layered jars.
Kubernetes manifests are in [`../deploy/k8s`](../deploy/k8s) (two replicas, probes, HPA, PDB, network policy,
read-only root filesystem). The login rate limiter is per instance, so with several replicas the real limit is
that number times ten a minute; the account lockout is in the database and holds across instances.

Nothing is deployed automatically. The CI workflow can publish the image to GitHub Packages when run by hand.
