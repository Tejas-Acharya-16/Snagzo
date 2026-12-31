# Architecture decisions

Short records of the choices that shape Snagzo's backend: what was decided, why, and what it costs. Each one
links to the code and the test that hold it in place.

| # | Decision | Status |
|---|---|---|
| [0001](0001-sell-once-with-advisory-locks.md) | Sell each piece once with Postgres advisory locks, not a queue or a distributed lock | Accepted |
| [0002](0002-strangler-fig-commerce-core.md) | Move commerce to Java with the strangler-fig pattern, behind switches, with a fallback | Accepted |
| [0003](0003-signed-edge-calls.md) | Only the Worker may call the Core: HMAC-signed requests, no public API | Accepted |
| [0004](0004-shared-contract-vectors.md) | Keep TypeScript and Java honest with shared test vectors | Accepted |
| [0005](0005-outbox-and-hash-chain.md) | Order events through a transactional outbox, chained with SHA-256 | Accepted |
