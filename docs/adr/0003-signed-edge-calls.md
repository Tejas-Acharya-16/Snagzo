# 0003. Only the Worker may call the Core

**Status:** accepted, Dec 2026

## Context
The Core runs on a public host (a free container). Anyone who finds its address could call checkout, flood
Fit Studio or scrape the catalogue.

## Decision
Every request carries `x-snagzo-edge: t=<unix>,s=<hex>`. `s` is an HMAC-SHA256 over the time, the method, the path and
the SHA-256 of the body, with a secret held only in Cloudflare and the Core's own settings. The Core refuses a
missing or wrong signature, and any time more than 60 seconds off. It refuses to start with
`require-edge` on and a secret under 32 characters. The buyer's IP travels in a header the Worker sets, and Bucket4j
limits per path and IP behind the signature.

## Consequences
- No public API surface to secure with user auth. The Worker is the only client.
- A replay is possible within 60 seconds. Checkout is idempotent by key, so a replay cannot buy twice.
- The signing scheme has test vectors (`contracts/vectors/edge.json`) that both languages must pass.
