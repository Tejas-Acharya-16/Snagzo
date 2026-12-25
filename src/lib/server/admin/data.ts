import "server-only";
import { testMode } from "@/config/site";
import { supabaseKeyHeaders, supabaseUrl } from "@/lib/supabaseKey";
import type { FunnelStep } from "@/lib/funnel";

/**
 * The admin page's numbers and actions in the database (supabase/migrations/008_admin.sql), through PostgREST with
 * the service role. Only server code imports this; the service role key never reaches a browser.
 */

export type Dashboard = {
  from: string; to: string;
  visitors: number; views: number; orders: number; revenue: number; prepaid: number; cod: number;
  daily: { day: string; visitors: number; views: number; orders: number; revenue: number }[];
  pieces_viewed: { id: string; views: number; visitors: number }[];
  pieces_ordered: { id: string; orders: number }[];
  pages: { path: string; views: number }[];
  referrers: { host: string; visitors: number }[];
  devices: Partial<Record<"phone" | "tablet" | "computer", number>>;
};

/** Visitors at each step from a visit to a placed order (009_funnel.sql); each step counts a visitor once per day. */
export type Funnel = {
  from: string; to: string;
  visitors: number; viewed_piece: number; added_to_bag: number; opened_checkout: number; pressed_pay: number; placed: number;
  closed_payment: number; payment_failed: number; outside_area: number;
};

export type MoveAction = "pack" | "ship" | "deliver" | "refunded";
export type MoveResult = "ok" | "stale" | "bad" | "missing";
export type View = { path: string; piece: string | null; fp: string; referrer: string | null; device: "phone" | "tablet" | "computer" };

export interface AdminData {
  dashboard(from: string, to: string): Promise<Dashboard>;
  stockCounts(): Promise<Record<string, number>>;
  setStock(listingId: string, units: number | null): Promise<void>;
  moveOrder(orderId: string, action: MoveAction, expected: string, by: string, courier?: string, tracking?: string): Promise<MoveResult>;
  shipments(orderIds: string[]): Promise<Record<string, { courier: string | null; tracking: string | null }>>;
  recordView(v: View): Promise<void>;
  funnel(from: string, to: string): Promise<Funnel>;
  recordStep(step: FunnelStep, fp: string): Promise<void>;
}

export class SupabaseAdminData implements AdminData {
  constructor(private url: string, private key: string, private fetchFn: typeof fetch = fetch) {}

  private async call<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
    const fetchFn = this.fetchFn; // plain call: Workers refuse fetch with another `this` (Illegal invocation)
    const res = await fetchFn(`${this.url.replace(/\/+$/, "")}/rest/v1/${path}`, {
      ...init,
      headers: {
        ...supabaseKeyHeaders(this.key),
        "Content-Type": "application/json",
        ...(init.prefer ? { Prefer: init.prefer } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`database ${path.split("?")[0]} ${res.status}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  }
  private rpc<T>(fn: string, args: Record<string, unknown>) {
    return this.call<T>(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
  }

  dashboard(from: string, to: string) { return this.rpc<Dashboard>("admin_dashboard", { p_from: from, p_to: to }); }

  async stockCounts() {
    const rows = await this.call<{ listing_id: string; units: number }[]>("stock_counts?select=listing_id,units");
    return Object.fromEntries(rows.map((r) => [r.listing_id, r.units]));
  }

  async setStock(listingId: string, units: number | null) {
    if (units === null) {
      await this.call(`stock_counts?listing_id=eq.${encodeURIComponent(listingId)}`, { method: "DELETE" });
      return;
    }
    await this.call("stock_counts?on_conflict=listing_id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: JSON.stringify({ listing_id: listingId, units, updated_at: new Date().toISOString() }),
    });
  }

  moveOrder(orderId: string, action: MoveAction, expected: string, by: string, courier?: string, tracking?: string) {
    return this.rpc<MoveResult>("admin_move_order", {
      p_order: orderId, p_action: action, p_expected: expected, p_by: by, p_courier: courier ?? null, p_tracking: tracking ?? null,
    });
  }

  async shipments(orderIds: string[]) {
    if (!orderIds.length) return {};
    const list = orderIds.map((id) => `"${id.replace(/"/g, "")}"`).join(",");
    const rows = await this.call<{ order_id: string; courier: string | null; tracking_number: string | null }[]>(
      `ops_shipments?order_id=in.(${encodeURIComponent(list)})&select=order_id,courier,tracking_number`);
    return Object.fromEntries(rows.map((r) => [r.order_id, { courier: r.courier, tracking: r.tracking_number }]));
  }

  async recordView(v: View) {
    await this.rpc("record_view", { p_path: v.path, p_piece: v.piece, p_fp: v.fp, p_referrer: v.referrer, p_device: v.device });
  }

  funnel(from: string, to: string) { return this.rpc<Funnel>("admin_funnel", { p_from: from, p_to: to }); }

  async recordStep(step: FunnelStep, fp: string) {
    await this.rpc("record_step", { p_step: step, p_fp: fp });
  }
}

/** India day (YYYY-MM-DD) of a moment. */
export function indiaDay(t: number | Date = Date.now()): string {
  return new Date(new Date(t).getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

/** Test mode and local runs: the same numbers, kept in memory (the shape matches admin_dashboard). */
export class MemoryAdminData implements AdminData {
  views: (View & { day: string })[] = [];
  steps: { step: FunnelStep; fp: string; day: string }[] = [];
  stock = new Map<string, number>();
  moves: { orderId: string; action: MoveAction }[] = [];
  ship = new Map<string, { courier: string | null; tracking: string | null }>();
  /** orders come from the memory store; set by the caller so the two stay one source */
  ordersFor: () => { id: string; createdAt: string; status: string; payment: string; total: number; items: { id: string }[] }[] = () => [];
  setStatus: (orderId: string, status: string) => void = () => {};

  async dashboard(from: string, to: string): Promise<Dashboard> {
    const days: string[] = [];
    for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
    const v = this.views.filter((x) => x.day >= from && x.day <= to);
    const placed = new Set(["paid", "cod_placed", "packed", "shipped", "delivered"]);
    const o = this.ordersFor().filter((x) => placed.has(x.status)).map((x) => ({ ...x, day: indiaDay(new Date(x.createdAt)) })).filter((x) => x.day >= from && x.day <= to);
    const uniq = (list: typeof v) => new Set(list.map((x) => `${x.day}:${x.fp}`)).size;
    const count = <T,>(list: T[], key: (t: T) => string | null) => {
      const m = new Map<string, T[]>();
      for (const t of list) { const k = key(t); if (k) m.set(k, [...(m.get(k) ?? []), t]); }
      return m;
    };
    const byPiece = count(v, (x) => x.piece);
    const ordered = count(o.flatMap((x) => x.items), (i) => i.id);
    const byPath = count(v, (x) => x.path);
    const byRef = count(v, (x) => x.referrer);
    const byDevice = count(v, (x) => x.device);
    return {
      from, to,
      visitors: days.reduce((n, d) => n + uniq(v.filter((x) => x.day === d)), 0),
      views: v.length,
      orders: o.length,
      revenue: o.reduce((n, x) => n + x.total, 0),
      prepaid: o.filter((x) => x.payment === "prepaid").length,
      cod: o.filter((x) => x.payment === "cod").length,
      daily: days.map((day) => {
        const dv = v.filter((x) => x.day === day);
        const dorders = o.filter((x) => x.day === day);
        return { day, visitors: uniq(dv), views: dv.length, orders: dorders.length, revenue: dorders.reduce((n, x) => n + x.total, 0) };
      }),
      pieces_viewed: [...byPiece].map(([id, l]) => ({ id, views: l.length, visitors: uniq(l) })).sort((a, b) => b.views - a.views).slice(0, 10),
      pieces_ordered: [...ordered].map(([id, l]) => ({ id, orders: l.length })).sort((a, b) => b.orders - a.orders).slice(0, 10),
      pages: [...byPath].map(([path, l]) => ({ path, views: l.length })).sort((a, b) => b.views - a.views).slice(0, 10),
      referrers: [...byRef].map(([host, l]) => ({ host, visitors: uniq(l) })).sort((a, b) => b.visitors - a.visitors).slice(0, 8),
      devices: Object.fromEntries([...byDevice].map(([d, l]) => [d, uniq(l)])),
    };
  }
  async stockCounts() { return Object.fromEntries(this.stock); }
  async setStock(id: string, units: number | null) { if (units === null) this.stock.delete(id); else this.stock.set(id, units); }
  async moveOrder(orderId: string, action: MoveAction, expected: string, _by: string, courier?: string, tracking?: string): Promise<MoveResult> {
    const order = this.ordersFor().find((x) => x.id === orderId);
    if (!order) return "missing";
    const next = action === "pack" && (expected === "paid" || expected === "cod_placed") ? "packed"
      : action === "ship" && expected === "packed" ? "shipped"
      : action === "deliver" && expected === "shipped" ? "delivered"
      : action === "refunded" && expected === "needs_refund" ? "refunded" : null;
    if (!next || (action === "ship" && (!courier?.trim() || !tracking?.trim()))) return "bad";
    if (order.status !== expected) return "stale";
    this.setStatus(orderId, next);
    if (action === "ship") this.ship.set(orderId, { courier: courier!.trim(), tracking: tracking!.trim() });
    this.moves.push({ orderId, action });
    return "ok";
  }
  async shipments(ids: string[]) { return Object.fromEntries(ids.filter((id) => this.ship.has(id)).map((id) => [id, this.ship.get(id)!])); }
  async recordView(v: View) { this.views.push({ ...v, day: indiaDay() }); }
  async recordStep(step: FunnelStep, fp: string) { this.steps.push({ step, fp, day: indiaDay() }); }
  async funnel(from: string, to: string): Promise<Funnel> {
    const inRange = (d: string) => d >= from && d <= to;
    const v = this.views.filter((x) => inRange(x.day));
    const s = this.steps.filter((x) => inRange(x.day));
    const uniq = (list: { day: string; fp: string }[]) => new Set(list.map((x) => `${x.day}:${x.fp}`)).size;
    const step = (name: FunnelStep) => uniq(s.filter((x) => x.step === name));
    const placed = new Set(["paid", "cod_placed", "packed", "shipped", "delivered"]);
    return {
      from, to,
      visitors: uniq(v),
      viewed_piece: uniq(v.filter((x) => x.piece)),
      added_to_bag: step("bag_add"),
      opened_checkout: uniq(v.filter((x) => x.path === "/checkout")),
      pressed_pay: step("pay_click"),
      placed: this.ordersFor().filter((x) => placed.has(x.status) && inRange(indiaDay(new Date(x.createdAt)))).length,
      closed_payment: step("pay_closed"),
      payment_failed: step("pay_failed"),
      outside_area: step("area_blocked"),
    };
  }
}

declare global {
  var __snagzoAdminData: AdminData | undefined;
}

export function adminData(): AdminData | null {
  if (globalThis.__snagzoAdminData) return globalThis.__snagzoAdminData;
  const url = supabaseUrl(process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && key) globalThis.__snagzoAdminData = new SupabaseAdminData(url, key);
  else if (testMode || process.env.NODE_ENV === "development") globalThis.__snagzoAdminData = new MemoryAdminData();
  return globalThis.__snagzoAdminData ?? null;
}
