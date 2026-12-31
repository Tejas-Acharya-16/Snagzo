// What a buyer hears on WhatsApp, and when. Only for buyers who ticked the box at checkout, only while
// the owner's switch is on, and each message kind at most once per order (claimed in the database first).
import type { EventMessage } from "@/lib/events/types";
import type { Handler } from "@/lib/events/pipeline";
import type { Order, Shipment } from "@/lib/server/store";
import { site } from "@/config/site";
import { TEMPLATES } from "./templates";
import { toWaNumber, type Sender } from "./cloud";

export type WaKind = "cod_confirm" | "packed" | "shipped" | "delivered" | "cart_reminder" | "reply_cod_confirmed" | "reply_cod_cancel";

/** The few things the WhatsApp jobs need from the database. */
export interface WaStore {
  getOrder(id: string): Promise<Order | null>;
  shipmentFor(orderId: string): Promise<Shipment | null>;
  /** true the first time (order, kind) is claimed; false if it was claimed before. */
  waClaim(orderId: string, kind: WaKind): Promise<boolean>;
  /** online orders started 1 to 24 h ago, not paid, buyer opted in, no reminder yet */
  waCartCandidates(limit: number): Promise<string[]>;
  paidOrdersForPhone(phone: string): Promise<number>;
}

const firstName = (o: Order) => (o.address.name.trim().split(/\s+/)[0] ?? "there").slice(0, 30);
const pieces = (o: Order) => {
  const names = o.items.map((i) => `${i.brand} ${i.title}`);
  return names.length <= 2 ? names.join(" and ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
};
const rupees = (n: number) => "₹" + new Intl.NumberFormat("en-IN").format(n);

const EVENT_KIND: Partial<Record<EventMessage["type"], WaKind>> = {
  "order.cod_placed": "cod_confirm", "order.packed": "packed", "order.shipped": "shipped", "order.delivered": "delivered",
};

/** The template message for one event, or null when nothing should be sent. Pure, so the tests can check it. */
export function messageFor(kind: WaKind, o: Order, shipment: Shipment | null) {
  const to = toWaNumber(o.phone);
  if (!to || !o.waUpdates) return null;
  const name = firstName(o);
  switch (kind) {
    case "cod_confirm":
      if (o.payment !== "cod") return null;
      return { to, name: TEMPLATES.codConfirm.name, body: [name, o.id, `${pieces(o)}, ${rupees(o.quote.total)}`],
               quickReplies: [`cod_confirm:${o.id}`, `cod_cancel:${o.id}`] };
    case "packed":
      return { to, name: TEMPLATES.packed.name, body: [name, o.id], urlSuffix: o.id };
    case "shipped":
      if (!shipment) return null;                       // nothing useful to say without the tracking number
      return { to, name: TEMPLATES.shipped.name, body: [name, o.id, shipment.courier, shipment.trackingNumber], urlSuffix: o.id };
    case "delivered":
      return { to, name: TEMPLATES.delivered.name, body: [name, o.id, String(site.returns.windowDays)], urlSuffix: o.id };
    case "cart_reminder":
      if (o.payment !== "prepaid" || !(o.status === "pending_payment" || o.status === "failed")) return null;
      return { to, name: TEMPLATES.cartReminder.name, body: [name, o.id, pieces(o)] };
    default:
      return null;
  }
}

/** Queue consumer: order events -> buyer messages. */
export function buyerWhatsApp(send: Sender, db: WaStore): Handler {
  return {
    name: "buyer-whatsapp",
    wants: (e) => e.type in EVENT_KIND,
    run: async (e) => {
      const kind = EVENT_KIND[e.type]!;
      const o = await db.getOrder(e.orderId);
      if (!o) return;
      const msg = messageFor(kind, o, kind === "shipped" ? await db.shipmentFor(o.id) : null);
      if (!msg) return;
      if (!(await db.waClaim(o.id, kind))) return;     // sent before (queue redelivery)
      await send(msg);
    },
  };
}

/** Cron: one gentle reminder for an unpaid online order. No discount code and no countdown (owner's call to add one). */
export async function cartReminders(send: Sender, db: WaStore, limit = 20): Promise<number> {
  let sent = 0;
  for (const id of await db.waCartCandidates(limit)) {
    const o = await db.getOrder(id);
    if (!o) continue;
    const msg = messageFor("cart_reminder", o, null);
    if (!msg) continue;
    if ((await db.paidOrdersForPhone(o.phone)) > 0) { await db.waClaim(o.id, "cart_reminder"); continue; } // they ordered anyway
    if (!(await db.waClaim(o.id, "cart_reminder"))) continue;
    await send(msg);
    sent++;
  }
  return sent;
}

export type ReplyResult = { orderId: string; action: "confirmed" | "cancel_asked" } | null;

/**
 * A buyer tapped Confirm order / Cancel order. The payload carries the order id; it only counts when the reply comes
 * from that order's own phone. Nothing changes the order itself: the owner sees the answer and acts in /admin.
 */
export async function handleCodReply(db: WaStore, from: string, payload: string): Promise<ReplyResult> {
  const m = /^cod_(confirm|cancel):([A-Za-z0-9]{1,32})$/.exec(payload);
  if (!m) return null;
  const o = await db.getOrder(m[2]!);
  if (!o || o.payment !== "cod") return null;
  if (toWaNumber(o.phone) !== from.replace(/\D/g, "")) return null;
  const kind: WaKind = m[1] === "confirm" ? "reply_cod_confirmed" : "reply_cod_cancel";
  if (!(await db.waClaim(o.id, kind))) return null;
  return { orderId: o.id, action: m[1] === "confirm" ? "confirmed" : "cancel_asked" };
}
