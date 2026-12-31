import "server-only";
import { z } from "zod";
import { AddressSchema, deliverable } from "@/lib/address";
import { quoteCart, type CartQuote, type PaymentMethod } from "@/lib/cart";
import { REFERRAL_PATTERN } from "@/config/offers";
import { site, testMode } from "@/config/site";
import { getProduct, imageUrl, priceOf, type Product } from "@/lib/products";
import { BAG_MAX } from "@/lib/bag";
import { fixFor } from "@/lib/fixes";
import { maxQty } from "@/lib/qty";
import { adminData } from "./admin/data";
import { createRazorpayOrder, paymentsLive, publicKeyId, verifyPaymentSignature } from "./razorpay";
import { newOrderId, PLACED_STATUSES, singleItems, type Order, type PayResult, type Store } from "./store";
import { kickPublisher } from "./events";

export const HOLD_MINUTES = 15;

export type Methods = { prepaid: boolean; cod: boolean; demo: boolean };

/** Which ways to pay are open right now. Demo payment exists only in test mode. */
export function methods(): Methods {
  const live = paymentsLive();
  return { prepaid: live || testMode, cod: site.cod || testMode, demo: !live && testMode };
}

const Ids = z.array(z.string().regex(/^[a-z0-9-]{3,32}$/)).min(1).max(BAG_MAX);
const Code = z.string().trim().max(24).optional().default("");
const Fixes = z.array(z.string().regex(/^[a-z0-9-]{3,32}$/)).max(BAG_MAX).optional().default([]);

export const QuoteBody = z.object({ ids: Ids, code: Code, fixes: Fixes, payment: z.enum(["prepaid", "cod"]).default("prepaid"), phone: z.string().optional() });
export const CheckoutBody = z.object({ ids: Ids, code: Code, fixes: Fixes, payment: z.enum(["prepaid", "cod"]), address: AddressSchema, waUpdates: z.boolean().optional() });
export const VerifyBody = z.object({
  orderId: z.string().regex(/^SZ[A-Z0-9x]{8,20}$/i),
  razorpay_payment_id: z.string().max(64).optional(),
  razorpay_signature: z.string().max(256).optional(),
  demo: z.boolean().optional(),
});

type Fail = { ok: false; status: number; error: string; unavailable?: string[] };
type QuoteIn = Omit<z.infer<typeof QuoteBody>, "fixes"> & { fixes?: string[] };
type CheckoutIn = Omit<z.infer<typeof CheckoutBody>, "fixes"> & { fixes?: string[] };

/**
 * Turns ids into products the buyer may actually buy, one entry per unit. Unknown, sold or sample pieces are refused.
 * A size the owner has several of may repeat up to its limit (and his private count, when known); a one-of-a-kind
 * piece counts once however often it is sent.
 */
export function resolveItems(ids: string[], counts: Record<string, number> = {}): { ok: true; items: Product[] } | Fail {
  const items: Product[] = [];
  const bad: string[] = [];
  const taken = new Map<string, number>();
  for (const id of ids) {
    const p = getProduct(id);
    if (!p || p.status !== "available" || (p.sample && !testMode)) { if (!bad.includes(id)) bad.push(id); continue; }
    const n = taken.get(id) ?? 0;
    if (p.stock !== "many") { if (n === 0) { taken.set(id, 1); items.push(p); } continue; }
    const cap = maxQty(p, counts[id]);
    if (n >= cap) {
      return { ok: false, status: 409, error: `Only ${cap} of ${p.title}, size ${p.size}, can be ordered. Lower the number in your bag and try again.` };
    }
    taken.set(id, n + 1);
    items.push(p);
  }
  if (bad.length) return { ok: false, status: 409, error: "Some pieces are no longer available.", unavailable: bad };
  return { ok: true, items };
}

/** The owner's private counts, to cap how many of a size can be ordered. A database hiccup means no cap beyond the default. */
async function stockCaps(ids: string[]): Promise<Record<string, number>> {
  if (new Set(ids).size === ids.length) return {}; // one of each: nothing to cap
  try {
    const d = adminData();
    return d ? await d.stockCounts() : {};
  } catch {
    return {};
  }
}

/** What the server read about the buyer's code; stays on the server (the Core's quote shadow gets it, the browser never does). */
export type CodeCtx = { firstOrder?: boolean; referralValid?: boolean };

async function codeContext(store: Store, code: string, phone: string | undefined): Promise<CodeCtx> {
  const ctx: CodeCtx = {};
  if (phone && /^[6-9]\d{9}$/.test(phone)) ctx.firstOrder = (await store.paidOrdersForPhone(phone)) === 0;
  const c = code.trim().toUpperCase();
  if (REFERRAL_PATTERN.test(c)) {
    const owner = await store.referralOwner(c);
    ctx.referralValid = Boolean(owner) && owner !== phone;
  }
  return ctx;
}

export async function quote(store: Store, body: QuoteIn): Promise<{ ok: true; quote: CartQuote; methods: Methods; unavailable: string[]; ctx: CodeCtx } | Fail> {
  const r = resolveItems(body.ids, await stockCaps(body.ids));
  if (!r.ok) return r;
  const taken = new Set(await store.unavailable());
  const unavailable = [...new Set(r.items.filter((p) => taken.has(p.id)).map((p) => p.id))];
  const ctx = await codeContext(store, body.code, body.phone);
  return { ok: true, quote: quoteCart(r.items, { code: body.code, payment: body.payment, ctx, fixes: body.fixes }), methods: methods(), unavailable, ctx };
}

export type PlaceResult =
  | { ok: true; orderId: string; next: "razorpay"; razorpay: { keyId: string; orderId: string; amount: number } }
  | { ok: true; orderId: string; next: "demo" | "done" }
  | Fail;

export async function placeOrder(store: Store, body: CheckoutIn): Promise<PlaceResult> {
  if (!site.orderingOpen) return { ok: false, status: 403, error: "Ordering is not open yet." };
  const m = methods();
  if (body.payment === "prepaid" && !m.prepaid) return { ok: false, status: 503, error: "Online payment is not set up yet." };
  if (body.payment === "cod" && !m.cod) return { ok: false, status: 400, error: "Cash on delivery is not available." };
  if (!deliverable(body.address.pincode)) return { ok: false, status: 400, error: "We do not deliver to this pincode yet." };
  // one cash-on-delivery order at a time per phone, so a fake number cannot tie up stock and courier trips
  if (body.payment === "cod" && (await store.openCodOrdersForPhone(body.address.phone)) > 0) {
    return { ok: false, status: 409, error: "You already have a cash-on-delivery order on the way. Pay online for this one, or wait until the first one is delivered." };
  }

  const r = resolveItems(body.ids, await stockCaps(body.ids));
  if (!r.ok) return r;
  const ctx = await codeContext(store, body.code, body.address.phone);
  const q = quoteCart(r.items, { code: body.code, payment: body.payment, ctx, fixes: body.fixes });
  const wanted = new Set(body.fixes ?? []);
  if (body.code && q.codeError) return { ok: false, status: 400, error: q.codeError };

  const id = newOrderId();
  // A listing the owner has many of is never held or sold out by an order; only single pieces are.
  const hold = await store.holdPieces([...new Set(r.items.filter((p) => p.stock !== "many").map((p) => p.id))], id, HOLD_MINUTES);
  if (!hold.ok) return { ok: false, status: 409, error: "Someone else is buying some of these pieces right now.", unavailable: hold.unavailable };

  const order: Order = {
    id, createdAt: new Date().toISOString(), status: "pending_payment", payment: body.payment,
    items: r.items.map((p) => {
      const f = wanted.has(p.id) ? fixFor(p) : null;
      return {
        id: p.id, brand: p.brand, title: p.title, size: p.size, price: priceOf(p), image: imageUrl(p, p.images[0] ?? ""),
        fix: f ? { jobs: f.jobs.map((j) => j.label), price: f.price } : null,
        ...(p.stock === "many" ? { stock: "many" as const } : {}),
      };
    }),
    quote: q, address: body.address, phone: body.address.phone, razorpayOrderId: null, paymentId: null,
    referralCode: q.code && REFERRAL_PATTERN.test(q.code) ? q.code : null,
    ...(site.whatsappUpdates && body.waUpdates === true ? { waUpdates: true } : {}),
  };

  try {
    if (body.payment === "cod") {
      await store.createOrder(order);
      const placed = await store.markCodPlaced(id);
      kickPublisher();
      if (placed === "conflict") return { ok: false, status: 409, error: "Someone else bought one of these pieces a moment ago. Nothing was charged.", unavailable: singleItems(order.items).map((i) => i.id) };
      await afterPurchase(store, order);
      return { ok: true, orderId: id, next: "done" };
    }
    if (m.demo) {
      await store.createOrder(order);
      kickPublisher();
      return { ok: true, orderId: id, next: "demo" };
    }
    const rz = await createRazorpayOrder(q.total, id, { snagzo_order: id });
    order.razorpayOrderId = rz.id;
    await store.createOrder(order);
    kickPublisher();
    return { ok: true, orderId: id, next: "razorpay", razorpay: { keyId: publicKeyId(), orderId: rz.id, amount: rz.amount } };
  } catch {
    await store.releaseHolds(id);
    return { ok: false, status: 502, error: "Could not start the payment. Nothing was charged. Please try again." };
  }
}

/** Browser comes back from Razorpay (or the demo). The signature is checked against OUR order record. */
export async function confirmPayment(store: Store, body: z.infer<typeof VerifyBody>): Promise<{ ok: true } | Fail> {
  const order = await store.getOrder(body.orderId);
  if (!order) return { ok: false, status: 404, error: "Order not found." };
  if (order.status === "paid" || (PLACED_STATUSES.has(order.status) && order.payment === "prepaid")) return { ok: true };
  if (order.status === "needs_refund") return { ok: false, status: 409, error: REFUND_MESSAGE };
  if (order.status !== "pending_payment") return { ok: false, status: 409, error: "This order cannot be paid." };

  let paymentId: string;
  if (body.demo) {
    if (!methods().demo) return { ok: false, status: 403, error: "Demo payments are off." };
    paymentId = "demo_" + order.id;
  } else {
    if (!order.razorpayOrderId || !body.razorpay_payment_id || !body.razorpay_signature) return { ok: false, status: 400, error: "Missing payment details." };
    if (!verifyPaymentSignature(order.razorpayOrderId, body.razorpay_payment_id, body.razorpay_signature)) {
      return { ok: false, status: 400, error: "Payment could not be verified." };
    }
    paymentId = body.razorpay_payment_id;
  }
  const res = await store.markPaid(order.id, paymentId);
  kickPublisher();
  if (res === "conflict") {
    console.error(`[needs_refund] order ${order.id} payment ${paymentId}: the piece went to another buyer first`);
    return { ok: false, status: 409, error: REFUND_MESSAGE };
  }
  if (res === "ok") await afterPurchase(store, order);
  return { ok: true };
}

const REFUND_MESSAGE = `Your payment reached us after another buyer got this piece, so we could not keep it for you. Your money is refunded to the way you paid, within ${site.returns.refundDays} working days. Write to us with your order number if it does not arrive.`;

/** Webhook path: same result as confirmPayment, safe to receive twice. */
export async function paidByWebhook(store: Store, razorpayOrderId: string, paymentId: string): Promise<PayResult> {
  const order = await store.getOrderByRazorpayId(razorpayOrderId);
  if (!order) return "missing";
  const res = await store.markPaid(order.id, paymentId);
  kickPublisher();
  if (res === "conflict") console.error(`[needs_refund] order ${order.id} payment ${paymentId}: the piece went to another buyer first`);
  if (res === "ok") await afterPurchase(store, order);
  return res;
}

async function afterPurchase(store: Store, order: Order) {
  if (order.referralCode) await store.recordReferralUse(order.referralCode, order.id, order.phone);
  await store.referralCodeFor(order.phone);
}

/** What the order page may show: no phone, no street address. The order id is long and random. */
export async function publicOrder(store: Store, id: string) {
  const o = await store.getOrder(id);
  if (!o) return null;
  const placed = PLACED_STATUSES.has(o.status);
  const [referral, shipment] = await Promise.all([
    placed ? store.referralCodeFor(o.phone) : null,
    o.status === "shipped" || o.status === "delivered" ? store.shipmentFor(o.id) : null,
  ]);
  return {
    id: o.id, status: o.status, payment: o.payment, items: o.items, quote: o.quote,
    firstName: o.address.name.split(" ")[0], city: o.address.city, createdAt: o.createdAt, referral, shipment,
  };
}
