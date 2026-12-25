// Where events are read from and receipts written to. Production: Supabase (functions in 004_events.sql).
import type { StoredEvent } from "./types";
import { supabaseKeyHeaders } from "@/lib/supabaseKey";

export interface EventSource {
  /** Oldest events not yet put on the queue. */
  unpublished(limit: number): Promise<StoredEvent[]>;
  markPublished(ids: number[]): Promise<number>;
  /** Has this consumer already finished this event? Delivery is at-least-once, so repeats are normal. */
  handled(eventId: number, consumer: string): Promise<boolean>;
  receipt(eventId: number, consumer: string): Promise<void>;
  /** Expired holds and old idempotency keys. */
  housekeeping(): Promise<unknown>;
}

export class SupabaseEvents implements EventSource {
  constructor(private url: string, private key: string, private fetchImpl: typeof fetch = fetch) {}

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    // Call fetch as a plain function: Workers throw "Illegal invocation" when fetch runs with `this` set to
    // another object, which broke the every-minute cron (holds never expired, order events never sent).
    const fetchFn = this.fetchImpl;
    const res = await fetchFn(`${this.url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { ...supabaseKeyHeaders(this.key), "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`events: ${fn} failed with ${res.status}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  async unpublished(limit: number) { return (await this.rpc<StoredEvent[]>("unpublished_events", { p_limit: limit })) ?? []; }
  async markPublished(ids: number[]) { return ids.length ? (await this.rpc<number>("mark_events_published", { p_ids: ids })) ?? 0 : 0; }
  async handled(eventId: number, consumer: string) { return Boolean(await this.rpc<boolean>("event_handled", { p_event: eventId, p_consumer: consumer })); }
  async receipt(eventId: number, consumer: string) { await this.rpc("record_event_receipt", { p_event: eventId, p_consumer: consumer }); }
  async housekeeping() { return this.rpc("housekeeping", {}); }
}
