# 0002. Move commerce to Java with the strangler-fig pattern

**Status:** accepted, Dec 2026

## Context
The storefront's checkout lived in TypeScript on Cloudflare Workers and was already taking real orders. The
backend had to grow into a Java service with real system design, without a big-bang rewrite and without the
store ever depending on a free-tier container that can sleep.

## Decision
The Commerce Core (`core-service`) takes over one capability at a time, each behind a switch the owner turns on:
1. `CORE_SHADOW`: the Worker still answers, and also asks the Core for a quote and logs any difference.
2. `CORE_CHECKOUT`: the Worker pings the Core (800 ms budget) and sends checkout to it. On a timeout, an error or an
   open circuit breaker it falls back to its own checkout. The order id comes from the idempotency key, so a retry
   that lands on the other path still finds the same order.

## Consequences
- The live store never needs the Core to be awake (a rule in `CLAUDE.md`).
- Two implementations of the same rules must agree. ADR 0004 covers how.
- Each switch can be turned off in seconds without a deploy of the Core.
