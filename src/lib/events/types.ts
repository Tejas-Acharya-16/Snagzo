// What travels on the Cloudflare Queue. No phone number, no address: only what the consumers need.
import { z } from "zod";
import type { ChainEvent } from "./chain";

export const EVENT_TYPES = [
  "order.created",
  "order.paid",
  "order.cod_placed",
  "order.failed",
  "order.cancelled",
  "order.needs_refund",
  "order.packed",
  "order.shipped",
  "order.delivered",
  "order.refunded",
  "order.pending_payment",
] as const;

export const EventData = z.object({
  payment: z.enum(["prepaid", "cod"]),
  total: z.number().int().nonnegative(),
  pieces: z.array(z.string().max(32)).max(20),
  from: z.string().nullable().optional(),
});

export const EventMessage = z.object({
  v: z.literal(1),
  id: z.number().int().positive(),
  orderId: z.string().regex(/^[A-Za-z0-9]{1,32}$/),
  seq: z.number().int().positive(),
  type: z.enum(EVENT_TYPES),
  status: z.string().max(32),
  data: EventData,
  createdAt: z.string().max(40),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});
export type EventMessage = z.infer<typeof EventMessage>;

/** One row of order_events as the database returns it. */
export type StoredEvent = ChainEvent & { id: number; published_at: string | null };

export function toMessage(e: StoredEvent): EventMessage {
  return EventMessage.parse({
    v: 1, id: e.id, orderId: e.order_id, seq: e.seq, type: e.type, status: e.status, data: e.data, createdAt: e.created_at, hash: e.hash,
  });
}
