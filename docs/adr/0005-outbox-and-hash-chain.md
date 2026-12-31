# 0005. Order events through a transactional outbox, chained with SHA-256

**Status:** accepted, Dec 2026

## Context
A paid order has to reach the owner's alerts, the back office and the sales dashboard, even if a consumer is
down. Order history must also be trustworthy when a buyer disputes what happened.

## Decision
A database trigger writes each order change to `order_events` in the same transaction as the change: the outbox.
A publisher sends new events to a Cloudflare Queue, where idempotent consumers and a dead-letter queue handle
them. The back office reads the same log as a consumer group with committed offsets and builds a CQRS read model.
Each event stores the SHA-256 of the event before it, so editing or deleting history breaks the chain.
SQL, TypeScript and Java verify it the same way.

## Consequences
- No dual writes: an order change and its event commit or fail together.
- Consumers must be idempotent (`event_receipts`).
- The chain shows tampering. It does not stop it, which is enough for an audit trail.
