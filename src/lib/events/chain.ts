// Tamper-evident order history. Each event stores the SHA-256 of the event before it for the same order.
// The recipe matches order_event_hash() in supabase/migrations/004_events.sql; tests/events.test.ts checks a
// vector computed by Postgres. No "server-only" and no "@/" imports: the Worker's cron and queue code uses this too.
import { createHash } from "node:crypto";

export const GENESIS = "0".repeat(64);

export type ChainEvent = {
  order_id: string;
  seq: number;
  type: string;
  status: string;
  data: unknown;
  created_at: string;
  prev_hash: string;
  hash: string;
};

const enc = new TextEncoder();

function compareKeys(a: string, b: string): number {
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.length !== y.length) return x.length - y.length;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

/**
 * The text Postgres prints for a jsonb value: object keys sorted by byte length, then by bytes,
 * with ", " and ": " between items. Event data only ever holds strings, integers, null and arrays of strings.
 */
export function pgJsonbText(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") {
    if (!Number.isSafeInteger(v)) throw new Error("event data holds integers only");
    return String(v);
  }
  if (Array.isArray(v)) return "[" + v.map(pgJsonbText).join(", ") + "]";
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return "{" + Object.keys(o).sort(compareKeys).map((k) => `${JSON.stringify(k)}: ${pgJsonbText(o[k])}`).join(", ") + "}";
  }
  throw new Error("unsupported value in event data");
}

/** Microseconds since 1970 for a timestamp as PostgREST returns it, e.g. 2026-12-19T10:00:00.123456+00:00. */
export function epochMicros(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}(?::?\d{2})?)$/.exec(iso.trim());
  if (!m || !m[1] || !m[3]) throw new Error("bad timestamp");
  let tz = m[3];
  if (/^[+-]\d{2}$/.test(tz)) tz += ":00";
  else if (/^[+-]\d{4}$/.test(tz)) tz = `${tz.slice(0, 3)}:${tz.slice(3)}`;
  const ms = Date.parse(`${m[1].replace(" ", "T")}${tz}`);
  if (Number.isNaN(ms)) throw new Error("bad timestamp");
  return (BigInt(ms) * BigInt(1000) + BigInt((m[2] ?? "").padEnd(6, "0"))).toString();
}

export function eventHash(prev: string, orderId: string, seq: number, type: string, status: string, data: unknown, createdAt: string): string {
  const text = [prev, orderId, String(seq), type, status, pgJsonbText(data), epochMicros(createdAt)].join("|");
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export type ChainCheck = { ok: true; events: number } | { ok: false; seq: number; reason: "gap" | "link" | "hash" };

/** Checks one order's events: numbered 1, 2, 3 with no gaps, each linked to the one before, each hash matching its contents. */
export function verifyChain(events: readonly ChainEvent[]): ChainCheck {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  let prev = GENESIS;
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    if (!e) break;
    if (e.seq !== i + 1) return { ok: false, seq: e.seq, reason: "gap" };
    if (e.prev_hash !== prev) return { ok: false, seq: e.seq, reason: "link" };
    if (e.hash !== eventHash(e.prev_hash, e.order_id, e.seq, e.type, e.status, e.data, e.created_at)) return { ok: false, seq: e.seq, reason: "hash" };
    prev = e.hash;
  }
  return { ok: true, events: sorted.length };
}
