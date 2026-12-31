import "server-only";
import { randomBytes } from "node:crypto";
import type { Address } from "@/lib/address";
import type { CartQuote, PaymentMethod } from "@/lib/cart";
import { testMode } from "@/config/site";
import { eventHash, GENESIS } from "@/lib/events/chain";
import type { EventSource } from "@/lib/events/source";
import type { StoredEvent } from "@/lib/events/types";
import { breakers, isRetryable, retry, UpstreamError } from "./resilience";
import { open, phoneHash, piiKeys, seal, type PiiKeys } from "./pii";
import { supabaseKeyHeaders, supabaseUrl } from "@/lib/supabaseKey";

/**
 * needs_refund: money arrived for a piece that another order already owns. The owner refunds it by hand.
 * packed, shipped, delivered and refunded are set by the back office (ops-service), see migration 006.
 */
export type OrderStatus =
  | "pending_payment" | "paid" | "cod_placed" | "failed" | "cancelled" | "needs_refund"
  | "packed" | "shipped" | "delivered" | "refunded";

/** A cash-on-delivery order still waiting for its cash: placed, packed or on the way. */
export const OPEN_COD: ReadonlySet<OrderStatus> = new Set<OrderStatus>(["cod_placed", "packed", "shipped"]);

/** A real purchase: paid or placed for cash on delivery, at any step after that. */
export const PLACED_STATUSES: ReadonlySet<OrderStatus> = new Set(["paid", "cod_placed", "packed", "shipped", "delivered"]);
/** Orders the admin list leaves out: checkouts that never got paid or placed. */
const HIDDEN_FROM_ADMIN: ReadonlySet<OrderStatus> = new Set(["pending_payment", "failed"]);
/** Steps an order reaches only after it was paid or placed, so a repeated payment report for it changes nothing. */
const AFTER_PLACED: ReadonlySet<OrderStatus> = new Set(["packed", "shipped", "delivered"]);

export type Shipment = { courier: string; trackingNumber: string };

export type OrderItem = {
  id: string; brand: string; title: string; size: string; price: number; image: string;
  /** the paid fix for this piece, if the buyer chose one */
  fix?: { jobs: string[]; price: number } | null;
  /** "many": the owner has several of this listing, so paying for it never marks it sold (migration 007) */
  stock?: "many";
};

/** Items that are a single piece: only these are held while paying and marked sold once paid. */
export const singleItems = (items: OrderItem[]) => items.filter((it) => it.stock !== "many");

export type Order = {
  id: string;
  createdAt: string;
  status: OrderStatus;
  payment: PaymentMethod;
  items: OrderItem[];
  quote: CartQuote;
  address: Address;
  phone: string;
  razorpayOrderId: string | null;
  paymentId: string | null;
  referralCode: string | null;
  /** The buyer ticked "Send my order updates on WhatsApp" (never pre-ticked). Absent on older orders. */
  waUpdates?: boolean;
};

/** A buyer's review waiting for the owner's approval. */
export type NewReview = { orderId: string; pieceId: string; piece: string; name: string; rating: number; text: string; createdAt: string };

export type HoldResult = { ok: true } | { ok: false; unavailable: string[] };
/** idem_claim in supabase/migrations/004_events.sql. */
export type IdemClaim = { state: "new" } | { state: "busy" } | { state: "mismatch" } | { state: "done"; status: number; response: unknown };
export type PayResult = "ok" | "already" | "missing" | "conflict";

export interface Store {
  /** Holds pieces for an order. All or nothing: if any piece is held or sold, none are held. */
  holdPieces(ids: string[], orderId: string, minutes: number): Promise<HoldResult>;
  releaseHolds(orderId: string): Promise<void>;
  unavailable(): Promise<string[]>;
  createOrder(o: Order): Promise<void>;
  getOrder(id: string): Promise<Order | null>;
  getOrderByRazorpayId(rzpId: string): Promise<Order | null>;
  /** The owner's admin page: the newest orders that got past checkout (not pending or failed), newest first. */
  recentOrders(limit: number): Promise<Order[]>;
  /**
   * pending_payment -> paid; marks pieces sold. "already" if it was paid before (webhook and browser both arrive).
   * "conflict": another order owns a piece (the hold ran out while the buyer was paying). The payment is kept on record
   * and the order becomes needs_refund; repeating the call gives "conflict" again.
   */
  markPaid(id: string, paymentId: string): Promise<PayResult>;
  /** COD order placed: pieces count as sold until the owner cancels. "conflict" cancels the order (someone else got there first). */
  markCodPlaced(id: string): Promise<PayResult>;
  markFailed(id: string): Promise<void>;
  paidOrdersForPhone(phone: string): Promise<number>;
  /** Cash-on-delivery orders for this phone that are placed but not yet delivered or closed. */
  openCodOrdersForPhone(phone: string): Promise<number>;
  referralOwner(code: string): Promise<string | null>;
  referralCodeFor(phone: string): Promise<string>;
  recordReferralUse(code: string, orderId: string, friendPhone: string): Promise<void>;
  /** Courier and tracking number once the back office marks the order shipped; null before that. */
  shipmentFor(orderId: string): Promise<Shipment | null>;
  /** Saves a review as pending. "duplicate" if this order already reviewed this piece. */
  addReview(r: NewReview): Promise<"ok" | "duplicate">;
  /** Idempotency keys: a retried checkout gets the first answer instead of placing a second order. */
  idemClaim(key: string, route: string, requestHash: string): Promise<IdemClaim>;
  idemSave(key: string, status: number, response: unknown): Promise<void>;
  /** Forget a key whose request failed on our side, so the buyer can try again with it. */
  idemDrop(key: string): Promise<void>;
  /** WhatsApp updates (011_whatsapp.sql): claim a message kind once per order; the buyer's STOP turns updates off. */
  waClaim(orderId: string, kind: string): Promise<boolean>;
  waCartCandidates(limit: number): Promise<string[]>;
  waOptOut(phone: string): Promise<number>;
}

export function newOrderId(): string {
  return "SZ" + randomBytes(12).toString("base64url").replace(/[-_]/g, "x").slice(0, 16).toUpperCase();
}

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newReferralCode(): string {
  const b = randomBytes(6);
  return "R-" + Array.from(b, (x) => REF_ALPHABET[x % REF_ALPHABET.length]).join("");
}

// ---------- in-memory store: tests and local demo only ----------
// It also keeps the order events that the database trigger writes in production (004_events.sql), with the same hashes.
export class MemoryStore implements Store, EventSource {
  holds = new Map<string, { orderId: string; until: number }>();
  /** piece id -> the order that owns it */
  sold = new Map<string, string>();
  orders = new Map<string, Order>();
  referrals = new Map<string, string>(); // code -> phone
  referralUses = new Map<string, { code: string; friendPhone: string }>();
  /** "orderId:pieceId" -> the pending review */
  reviews = new Map<string, NewReview>();
  shipments = new Map<string, Shipment>();
  events: StoredEvent[] = [];
  receipts = new Set<string>();
  idem = new Map<string, { route: string; hash: string; status: number | null; response: unknown; at: number }>();
  waSent = new Set<string>();
  now = () => Date.now();

  /** Same as the record_order_event() trigger: one chained event per insert or status change. */
  private record(o: Order, from: OrderStatus | null) {
    const mine = this.events.filter((e) => e.order_id === o.id);
    const last = mine.at(-1);
    const prev = last?.hash ?? GENESIS;
    const seq = (last?.seq ?? 0) + 1;
    const type = from === null ? "order.created" : `order.${o.status}`;
    const data = { payment: o.payment, total: o.quote.total, pieces: o.items.map((i) => i.id), from };
    const created_at = new Date(this.now()).toISOString();
    this.events.push({
      id: this.events.length + 1, order_id: o.id, seq, type, status: o.status, data, created_at, prev_hash: prev,
      hash: eventHash(prev, o.id, seq, type, o.status, data, created_at), published_at: null,
    });
  }
  private setStatus(o: Order, next: OrderStatus) {
    if (o.status === next) return;
    const from = o.status;
    o.status = next;
    this.record(o, from);
  }

  async holdPieces(ids: string[], orderId: string, minutes: number): Promise<HoldResult> {
    const t = this.now();
    const unavailable = ids.filter((id) => {
      if (this.sold.has(id)) return true;
      const h = this.holds.get(id);
      return Boolean(h && h.until > t && h.orderId !== orderId);
    });
    if (unavailable.length) return { ok: false, unavailable };
    for (const id of ids) this.holds.set(id, { orderId, until: t + minutes * 60_000 });
    return { ok: true };
  }
  async releaseHolds(orderId: string) {
    for (const [id, h] of this.holds) if (h.orderId === orderId) this.holds.delete(id);
  }
  async unavailable() {
    const t = this.now();
    return [...new Set([...this.sold.keys(), ...[...this.holds].filter(([, h]) => h.until > t).map(([id]) => id)])];
  }
  async createOrder(o: Order) {
    const copy = structuredClone(o);
    this.orders.set(o.id, copy);
    this.record(copy, null);
  }
  async getOrder(id: string) { return structuredClone(this.orders.get(id) ?? null); }
  async recentOrders(limit: number) {
    return [...this.orders.values()].filter((o) => !HIDDEN_FROM_ADMIN.has(o.status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map((o) => structuredClone(o));
  }
  /** Admin page in test mode: the same status change the admin_move_order function makes. */
  adminSetStatus(id: string, next: OrderStatus) {
    const o = this.orders.get(id);
    if (o) this.setStatus(o, next);
  }
  async getOrderByRazorpayId(rzp: string) {
    for (const o of this.orders.values()) if (o.razorpayOrderId === rzp) return structuredClone(o);
    return null;
  }
  /** Same rules as the mark_paid SQL function in supabase/migrations/007_many_stock.sql. */
  private ownedByAnother(o: Order) { return singleItems(o.items).some((it) => { const owner = this.sold.get(it.id); return owner !== undefined && owner !== o.id; }); }
  private claim(o: Order) { for (const it of singleItems(o.items)) { this.sold.set(it.id, o.id); this.holds.delete(it.id); } }
  async markPaid(id: string, paymentId: string): Promise<PayResult> {
    const o = this.orders.get(id);
    if (!o) return "missing";
    if (o.status === "paid" || (AFTER_PLACED.has(o.status) && o.payment === "prepaid")) return "already";
    if (o.status === "needs_refund") return "conflict";
    if (o.status !== "pending_payment" && o.status !== "failed") {
      o.paymentId ??= paymentId;
      if (o.status === "cancelled") this.setStatus(o, "needs_refund");
      return "conflict";
    }
    if (this.ownedByAnother(o)) {
      this.setStatus(o, "needs_refund");
      o.paymentId = paymentId;
      await this.releaseHolds(id);
      return "conflict";
    }
    this.setStatus(o, "paid");
    o.paymentId = paymentId;
    this.claim(o);
    return "ok";
  }
  async markCodPlaced(id: string): Promise<PayResult> {
    const o = this.orders.get(id);
    if (!o) return "missing";
    if (o.status === "cod_placed" || (AFTER_PLACED.has(o.status) && o.payment === "cod")) return "already";
    if (o.status !== "pending_payment") return "conflict";
    const t = this.now();
    const heldByAnother = singleItems(o.items).some((it) => { const h = this.holds.get(it.id); return Boolean(h && h.until > t && h.orderId !== id); });
    if (this.ownedByAnother(o) || heldByAnother) {
      this.setStatus(o, "cancelled");
      await this.releaseHolds(id);
      return "conflict";
    }
    this.setStatus(o, "cod_placed");
    this.claim(o);
    return "ok";
  }
  async markFailed(id: string) {
    const o = this.orders.get(id);
    if (!o || o.status !== "pending_payment") return;
    this.setStatus(o, "failed");
    await this.releaseHolds(id);
  }
  async paidOrdersForPhone(phone: string) {
    return [...this.orders.values()].filter((o) => o.phone === phone && PLACED_STATUSES.has(o.status)).length;
  }
  async openCodOrdersForPhone(phone: string) {
    return [...this.orders.values()].filter((o) => o.phone === phone && o.payment === "cod" && OPEN_COD.has(o.status)).length;
  }
  async shipmentFor(orderId: string) { return this.shipments.get(orderId) ?? null; }
  /** Test mode only: what the back office does to an order (compare-and-set, like FulfilmentService). */
  advance(id: string, from: OrderStatus, to: OrderStatus, shipment?: Shipment) {
    const o = this.orders.get(id);
    if (!o || o.status !== from) return false;
    this.setStatus(o, to);
    if (shipment) this.shipments.set(id, shipment);
    return true;
  }
  async referralOwner(code: string) { return this.referrals.get(code) ?? null; }
  async referralCodeFor(phone: string) {
    for (const [c, p] of this.referrals) if (p === phone) return c;
    const c = newReferralCode();
    this.referrals.set(c, phone);
    return c;
  }
  async recordReferralUse(code: string, orderId: string, friendPhone: string) {
    this.referralUses.set(orderId, { code, friendPhone });
  }
  async addReview(r: NewReview): Promise<"ok" | "duplicate"> {
    const k = `${r.orderId}:${r.pieceId}`;
    if (this.reviews.has(k)) return "duplicate";
    this.reviews.set(k, { ...r });
    return "ok";
  }
  async idemClaim(key: string, route: string, hash: string): Promise<IdemClaim> {
    const t = this.now();
    const k = this.idem.get(key);
    if (!k || k.at < t - 24 * 3600_000) {
      this.idem.set(key, { route, hash, status: null, response: null, at: t });
      return { state: "new" };
    }
    if (k.route !== route || k.hash !== hash) return { state: "mismatch" };
    if (k.status === null) return { state: "busy" };
    return { state: "done", status: k.status, response: structuredClone(k.response) };
  }
  async idemSave(key: string, status: number, response: unknown) {
    const k = this.idem.get(key);
    if (k) { k.status = status; k.response = structuredClone(response); }
  }
  async idemDrop(key: string) {
    if (this.idem.get(key)?.status === null) this.idem.delete(key);
  }
  /** WhatsApp dedupe, like wa_claim() in 011_whatsapp.sql. */
  async waClaim(orderId: string, kind: string) {
    const k = `${orderId}:${kind}`;
    if (this.waSent.has(k)) return false;
    this.waSent.add(k); return true;
  }
  async waCartCandidates(limit: number) {
    const now = this.now();
    return [...this.orders.values()]
      .filter((o) => o.waUpdates && o.payment === "prepaid" && (o.status === "pending_payment" || o.status === "failed"))
      .filter((o) => { const age = now - Date.parse(o.createdAt); return age >= 60 * 60_000 && age <= 24 * 3600_000; })
      .filter((o) => !this.waSent.has(`${o.id}:cart_reminder`))
      .slice(0, limit).map((o) => o.id);
  }
  async waOptOut(phone: string) {
    let n = 0;
    for (const o of this.orders.values()) if (o.phone === phone && o.waUpdates) { o.waUpdates = false; n++; }
    return n;
  }

  // EventSource, for the publisher and consumer tests
  async unpublished(limit: number) { return this.events.filter((e) => !e.published_at).slice(0, limit).map((e) => ({ ...e })); }
  async markPublished(ids: number[]) {
    let n = 0;
    for (const e of this.events) if (ids.includes(e.id) && !e.published_at) { e.published_at = new Date(this.now()).toISOString(); n++; }
    return n;
  }
  async handled(eventId: number, consumer: string) { return this.receipts.has(`${eventId}:${consumer}`); }
  async receipt(eventId: number, consumer: string) { this.receipts.add(`${eventId}:${consumer}`); }
  async housekeeping() {
    const t = this.now();
    let holds = 0;
    for (const [id, h] of this.holds) if (h.until < t) { this.holds.delete(id); holds++; }
    return { expired_holds: holds };
  }
}

// ---------- Supabase store: production (see supabase/migrations/001_init.sql) ----------
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server only; never NEXT_PUBLIC_).
// NOTE: written against PostgREST; run the tests in docs/PAYMENTS.md on a Supabase project before going live.
// With PII_KEY and PII_HASH_KEY set, names, phones and addresses are sealed before they leave the Worker (005_pii.sql).
export class SupabaseStore implements Store {
  constructor(private url: string, private key: string, private pii: PiiKeys | null = piiKeys()) {}

  get encrypted(): boolean { return this.pii !== null; }

  /** PostgREST filter matching a phone, whether the row was written sealed (hash) or before the keys existed (plain). */
  private phoneFilter(column: "phone" | "friend_phone", phone: string): string {
    if (!this.pii) return `${column}=eq.${encodeURIComponent(phone)}`;
    return `or=${encodeURIComponent(`(${column}_hash.eq.${phoneHash(phone, this.pii)},${column}.eq.${phone})`)}`;
  }

  /**
   * One PostgREST call with an 8 second timeout, behind the database circuit breaker. Reads (GET) are retried
   * with backoff on network errors and 5xx; writes are not, because a retried write could run twice.
   */
  private async call<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
    const once = async (): Promise<T> => {
      const res = await fetch(`${this.url}/rest/v1/${path}`, {
        ...init,
        headers: {
          ...supabaseKeyHeaders(this.key),
          "Content-Type": "application/json",
          ...(init.prefer ? { Prefer: init.prefer } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) throw new UpstreamError("database", res.status);
      const text = await res.text();
      return (text ? JSON.parse(text) : null) as T;
    };
    const isRead = (init.method ?? "GET").toUpperCase() === "GET";
    return breakers.db.run(() => (isRead ? retry(once, { retryOn: isRetryable }) : once()));
  }
  private rpc<T>(fn: string, args: Record<string, unknown>) {
    return this.call<T>(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
  }
  private row(r: Record<string, unknown>): Order {
    const id = String(r.id);
    let address = r.address as Address | null;
    if (typeof r.pii === "string") {
      if (!this.pii) throw new Error("This order is encrypted and PII_KEY is not set");
      address = open<Address>(r.pii, `order:${id}`, this.pii);
    }
    if (!address) throw new Error("Order has no contact details");
    return {
      id, createdAt: String(r.created_at), status: r.status as OrderStatus, payment: r.payment as PaymentMethod,
      items: r.items as OrderItem[], quote: r.quote as CartQuote, address, phone: address.phone ?? String(r.phone),
      razorpayOrderId: (r.razorpay_order_id as string | null) ?? null, paymentId: (r.payment_id as string | null) ?? null,
      referralCode: (r.referral_code as string | null) ?? null,
      waUpdates: r.wa_updates === true,
    };
  }

  async holdPieces(ids: string[], orderId: string, minutes: number): Promise<HoldResult> {
    if (!ids.length) return { ok: true };
    const unavailable = await this.rpc<string[]>("hold_pieces", { p_ids: ids, p_order: orderId, p_minutes: minutes });
    return unavailable && unavailable.length ? { ok: false, unavailable } : { ok: true };
  }
  async releaseHolds(orderId: string) {
    await this.call(`piece_holds?order_id=eq.${encodeURIComponent(orderId)}`, { method: "DELETE" });
  }
  async unavailable() {
    return (await this.rpc<string[]>("unavailable_pieces", {})) ?? [];
  }
  async createOrder(o: Order) {
    await this.call("orders", {
      method: "POST", prefer: "return=minimal",
      body: JSON.stringify({
        id: o.id, created_at: o.createdAt, status: o.status, payment: o.payment, items: o.items, quote: o.quote,
        ...(this.pii
          ? { pii: seal(o.address, `order:${o.id}`, this.pii), phone_hash: phoneHash(o.phone, this.pii), address: null, phone: null }
          : { address: o.address, phone: o.phone }),
        razorpay_order_id: o.razorpayOrderId, payment_id: o.paymentId, referral_code: o.referralCode, total: o.quote.total,
        // only sent when ticked, so a database without migration 011 keeps working while WhatsApp updates are off
        ...(o.waUpdates ? { wa_updates: true } : {}),
      }),
    });
  }
  async getOrder(id: string) {
    const rows = await this.call<Record<string, unknown>[]>(`orders?id=eq.${encodeURIComponent(id)}&select=*`);
    return rows[0] ? this.row(rows[0]) : null;
  }
  async recentOrders(limit: number) {
    const rows = await this.call<Record<string, unknown>[]>(
      `orders?status=not.in.(${[...HIDDEN_FROM_ADMIN].join(",")})&select=*&order=created_at.desc&limit=${Math.min(Math.max(limit, 1), 200)}`);
    return rows.map((r) => this.row(r));
  }
  async getOrderByRazorpayId(rzp: string) {
    const rows = await this.call<Record<string, unknown>[]>(`orders?razorpay_order_id=eq.${encodeURIComponent(rzp)}&select=*`);
    return rows[0] ? this.row(rows[0]) : null;
  }
  async markPaid(id: string, paymentId: string): Promise<PayResult> {
    return (await this.rpc<PayResult>("mark_paid", { p_order: id, p_payment: paymentId })) ?? "missing";
  }
  // Before migration 002 this function returned nothing (null). Treat that as success so an old database keeps working.
  async markCodPlaced(id: string): Promise<PayResult> {
    return (await this.rpc<PayResult>("mark_cod_placed", { p_order: id })) ?? "ok";
  }
  async markFailed(id: string) { await this.rpc("mark_failed", { p_order: id }); }
  async paidOrdersForPhone(phone: string) {
    const rows = await this.call<unknown[]>(`orders?${this.phoneFilter("phone", phone)}&status=in.(${[...PLACED_STATUSES].join(",")})&select=id&limit=1`);
    return rows.length;
  }
  async openCodOrdersForPhone(phone: string) {
    const rows = await this.call<unknown[]>(`orders?${this.phoneFilter("phone", phone)}&payment=eq.cod&status=in.(${[...OPEN_COD].join(",")})&select=id&limit=1`);
    return rows.length;
  }
  async shipmentFor(orderId: string): Promise<Shipment | null> {
    try {
      const rows = await this.call<{ courier: string | null; tracking_number: string | null }[]>(
        `ops_shipments?order_id=eq.${encodeURIComponent(orderId)}&select=courier,tracking_number&limit=1`);
      const r = rows[0];
      return r?.courier && r.tracking_number ? { courier: r.courier, trackingNumber: r.tracking_number } : null;
    } catch {
      return null; // the back office's table is not there yet, or the database is slow: the order page still works
    }
  }
  async referralOwner(code: string) {
    const rows = await this.call<{ phone: string | null; phone_sealed?: string | null }[]>(`referral_codes?code=eq.${encodeURIComponent(code)}&select=*`);
    const r = rows[0];
    if (!r) return null;
    if (r.phone_sealed && this.pii) return open<string>(r.phone_sealed, `referral:${code}`, this.pii);
    return r.phone ?? null;
  }
  async referralCodeFor(phone: string) {
    const rows = await this.call<{ code: string }[]>(`referral_codes?${this.phoneFilter("phone", phone)}&select=code`);
    if (rows[0]) return rows[0].code;
    const code = newReferralCode();
    const who = this.pii ? { phone: null, phone_hash: phoneHash(phone, this.pii), phone_sealed: seal(phone, `referral:${code}`, this.pii) } : { phone };
    await this.call("referral_codes", { method: "POST", prefer: "return=minimal", body: JSON.stringify({ code, ...who }) });
    return code;
  }
  async recordReferralUse(code: string, orderId: string, friendPhone: string) {
    const friend = this.pii ? { friend_phone: null, friend_phone_hash: phoneHash(friendPhone, this.pii) } : { friend_phone: friendPhone };
    await this.call("referral_uses", { method: "POST", prefer: "return=minimal,resolution=ignore-duplicates", body: JSON.stringify({ order_id: orderId, code, ...friend }) });
  }
  // see supabase/migrations/003_reviews.sql; the unique (order_id, piece_id) makes a second review a 409
  async addReview(r: NewReview): Promise<"ok" | "duplicate"> {
    const res = await fetch(`${this.url}/rest/v1/reviews`, {
      method: "POST",
      headers: { ...supabaseKeyHeaders(this.key), "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ order_id: r.orderId, piece_id: r.pieceId, piece: r.piece, name: r.name, rating: r.rating, text: r.text, created_at: r.createdAt }),
      cache: "no-store",
    });
    if (res.status === 409) return "duplicate";
    if (!res.ok) throw new Error(`Store request failed: ${res.status}`);
    return "ok";
  }
  async idemClaim(key: string, route: string, requestHash: string): Promise<IdemClaim> {
    return await this.rpc<IdemClaim>("idem_claim", { p_key: key, p_route: route, p_hash: requestHash });
  }
  async idemSave(key: string, status: number, response: unknown) { await this.rpc("idem_save", { p_key: key, p_status: status, p_response: response }); }
  async idemDrop(key: string) { await this.rpc("idem_drop", { p_key: key }); }
  async waClaim(orderId: string, kind: string) { return Boolean(await this.rpc<boolean>("wa_claim", { p_order: orderId, p_kind: kind })); }
  async waCartCandidates(limit: number) { return (await this.rpc<string[]>("wa_cart_candidates", { p_limit: limit })) ?? []; }
  async waOptOut(phone: string) {
    const rows = await this.call<unknown[]>(`orders?${this.phoneFilter("phone", phone)}&wa_updates=is.true&select=id`, {
      method: "PATCH", body: JSON.stringify({ wa_updates: false }), prefer: "return=representation",
    });
    return rows?.length ?? 0;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __snagzoStore: Store | undefined;
}

/** The live store when Supabase is configured; the memory store only in test mode or local dev. */
export function getStore(): Store | null {
  if (globalThis.__snagzoStore) return globalThis.__snagzoStore;
  const url = supabaseUrl(process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && key) globalThis.__snagzoStore = new SupabaseStore(url, key);
  else if (testMode || process.env.NODE_ENV === "development") globalThis.__snagzoStore = new MemoryStore();
  return globalThis.__snagzoStore ?? null;
}
