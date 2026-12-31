# 0001. Sell each piece once with Postgres advisory locks

**Status:** accepted, Dec 2026

## Context
Most pieces exist once. On a Friday drop many buyers press Buy on the same piece within a second. Selling it twice
means a refund, an apology and a lost customer. The store runs on free plans: one Postgres (Supabase), no Redis,
no message broker that can hold a lock.

## Decision
A checkout holds its pieces inside one Postgres transaction (`hold_pieces`). It takes a transaction-scoped advisory
lock per piece, always in the same sorted order of lock keys, so two carts can never deadlock. The hold is all or nothing: if any
piece is taken, nothing is held. A paid order turns its holds into `sold_pieces`, which has a unique key per
piece. That key is the final guard if any code path forgets the lock. Holds expire after 15 minutes. A listing the owner has several of (`stock: many`) skips `sold_pieces` and sells until the owner marks it sold.

## Why not something else
- A distributed lock (Redlock) needs Redis and has known failure modes under clock drift. Postgres is already the source of truth.
- `SELECT ... FOR UPDATE` on a stock row works, but advisory locks also cover pieces that have no row yet and keep the lock order explicit.
- A queue per piece serialises well but adds a broker, and a buyer would wait on it.

## Consequences
- Proven by tests, not by argument: `supabase/tests/run.sh` (2,400 transactions over 8 connections, 0 double sales,
  0 deadlocks) and `CheckoutIT.sixtyFourBuyersRaceForOnePieceAndExactlyOneWins` (64 virtual threads, 1 winner).
- Every write that touches stock must go through `hold_pieces`, `mark_paid` or `mark_cod_placed`. Code review and the
  unique key enforce that.
- Throughput per piece is one checkout at a time, which is the point.
