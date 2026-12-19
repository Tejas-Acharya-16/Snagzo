// The outbox publisher (database -> Cloudflare Queue) and the queue consumer.
// Same shape as WealthSense's outbox -> Kafka -> consumers, on Cloudflare's free plan.
import { EventMessage, toMessage } from "./types";
import type { EventSource } from "./source";

export type QueueLike = { sendBatch(messages: { body: EventMessage; contentType?: "json" }[]): Promise<unknown> };
export type MessageLike = { id: string; body: unknown; attempts: number; ack(): void; retry(opts?: { delaySeconds?: number }): void };
export type Handler = { name: string; wants(e: EventMessage): boolean; run(e: EventMessage): Promise<void> };

const log = (level: "info" | "error", msg: string, extra: Record<string, unknown> = {}) =>
  (level === "error" ? console.error : console.log)(JSON.stringify({ level, msg, ...extra }));

/**
 * Moves up to `limit` new events onto the queue, then marks them published.
 * If marking fails after sending, the same events are sent again next time; consumers skip repeats.
 */
export async function publishOnce(src: EventSource, queue: QueueLike, limit = 50): Promise<number> {
  const events = await src.unpublished(limit);
  if (!events.length) return 0;
  await queue.sendBatch(events.map((e) => ({ body: toMessage(e), contentType: "json" as const })));
  await src.markPublished(events.map((e) => e.id));
  return events.length;
}

/** Keeps publishing until the backlog is empty or `rounds` batches have gone. */
export async function drain(src: EventSource, queue: QueueLike, rounds = 5, limit = 50): Promise<number> {
  let total = 0;
  for (let i = 0; i < rounds; i++) {
    const n = await publishOnce(src, queue, limit);
    total += n;
    if (n < limit) break;
  }
  return total;
}

/** Seconds to wait before trying a failed message again: 10, 20, 40, 80, 160, then 300. */
export function retryDelay(attempts: number): number {
  return Math.min(300, 10 * 2 ** Math.max(0, Math.min(attempts - 1, 5)));
}

export type ConsumeResult = { acked: number; retried: number; dropped: number };

/**
 * Handles a batch from the queue. Each handler runs at most once per event (receipts), a failed message is
 * retried later with a growing delay, and after the queue's max_retries it goes to the dead-letter queue.
 * A message that is not a valid event is dropped and logged: retrying it would never help.
 */
export async function consume(messages: readonly MessageLike[], src: Pick<EventSource, "handled" | "receipt">, handlers: readonly Handler[]): Promise<ConsumeResult> {
  const out: ConsumeResult = { acked: 0, retried: 0, dropped: 0 };
  for (const m of messages) {
    const parsed = EventMessage.safeParse(m.body);
    if (!parsed.success) {
      log("error", "events: dropped a message that is not a valid event", { messageId: m.id });
      m.ack();
      out.dropped++;
      continue;
    }
    const e = parsed.data;
    try {
      for (const h of handlers) {
        if (!h.wants(e)) continue;
        if (await src.handled(e.id, h.name)) continue;
        await h.run(e);
        await src.receipt(e.id, h.name);
      }
      m.ack();
      out.acked++;
    } catch (err) {
      log("error", "events: handler failed, will retry", { eventId: e.id, type: e.type, attempts: m.attempts, error: err instanceof Error ? err.message : "unknown" });
      m.retry({ delaySeconds: retryDelay(m.attempts) });
      out.retried++;
    }
  }
  return out;
}
