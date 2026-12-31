// The database calls the WhatsApp jobs make from the Worker's cron and queue consumer.
// Not the app's SupabaseStore: that file is "server-only" (Next.js), which the plain Worker bundle cannot load.
import type { Order, Shipment } from "@/lib/server/store";
import type { Address } from "@/lib/address";
import { open, phoneHash, type PiiKeys } from "@/lib/server/pii";
import { supabaseKeyHeaders } from "@/lib/supabaseKey";
import type { WaKind, WaStore } from "./buyer";

const PLACED = ["paid", "cod_placed", "packed", "shipped", "delivered"];

export class SupabaseWa implements WaStore {
  constructor(private url: string, private key: string, private pii: PiiKeys | null, private fetchImpl: typeof fetch = fetch) {}

  private async call<T>(path: string, init: { method?: string; body?: string } = {}): Promise<T> {
    const f = this.fetchImpl;
    const res = await f(`${this.url}/rest/v1/${path}`, {
      method: init.method ?? "GET", body: init.body,
      headers: { ...supabaseKeyHeaders(this.key), "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`whatsapp db: ${path.split("?")[0]} failed with ${res.status}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  async getOrder(id: string): Promise<Order | null> {
    const rows = await this.call<Record<string, unknown>[]>(`orders?id=eq.${encodeURIComponent(id)}&select=*`);
    const r = rows[0];
    if (!r) return null;
    let address = r.address as Address | null;
    if (typeof r.pii === "string") {
      if (!this.pii) return null;                 // sealed and no key here: never guess a number
      address = open<Address>(r.pii, `order:${id}`, this.pii);
    }
    if (!address) return null;
    return {
      id, createdAt: String(r.created_at), status: r.status as Order["status"], payment: r.payment as Order["payment"],
      items: r.items as Order["items"], quote: r.quote as Order["quote"], address, phone: address.phone ?? String(r.phone),
      razorpayOrderId: (r.razorpay_order_id as string | null) ?? null, paymentId: (r.payment_id as string | null) ?? null,
      referralCode: (r.referral_code as string | null) ?? null, waUpdates: r.wa_updates === true,
    };
  }

  async shipmentFor(orderId: string): Promise<Shipment | null> {
    try {
      const rows = await this.call<{ courier: string | null; tracking_number: string | null }[]>(
        `ops_shipments?order_id=eq.${encodeURIComponent(orderId)}&select=courier,tracking_number&limit=1`);
      const r = rows[0];
      return r?.courier && r.tracking_number ? { courier: r.courier, trackingNumber: r.tracking_number } : null;
    } catch {
      return null;
    }
  }

  async waClaim(orderId: string, kind: WaKind) {
    return Boolean(await this.call<boolean>("rpc/wa_claim", { method: "POST", body: JSON.stringify({ p_order: orderId, p_kind: kind }) }));
  }

  async waCartCandidates(limit: number) {
    return (await this.call<string[]>("rpc/wa_cart_candidates", { method: "POST", body: JSON.stringify({ p_limit: limit }) })) ?? [];
  }

  async paidOrdersForPhone(phone: string) {
    const filter = this.pii
      ? `or=${encodeURIComponent(`(phone_hash.eq.${phoneHash(phone, this.pii)},phone.eq.${phone})`)}`
      : `phone=eq.${encodeURIComponent(phone)}`;
    const rows = await this.call<unknown[]>(`orders?${filter}&status=in.(${PLACED.join(",")})&select=id&limit=1`);
    return rows.length;
  }
}
