import Link from "next/link";
import type { Metadata } from "next";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { OrderActions } from "@/components/admin/OrderActions";
import { requireAdmin } from "@/lib/server/admin/guard";
import { data } from "@/lib/server/admin/service";
import { getStore, type Order } from "@/lib/server/store";
import { inr } from "@/lib/pricing";
import { groupIds } from "@/lib/qty";
import { sizeLabel } from "@/lib/sizeNumber";
import { getProduct } from "@/lib/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders" };

const TABS = [
  { key: "pack", label: "To pack", statuses: ["paid", "cod_placed"] },
  { key: "ship", label: "To ship", statuses: ["packed"] },
  { key: "way", label: "On the way", statuses: ["shipped"] },
  { key: "refund", label: "Refund needed", statuses: ["needs_refund"] },
  { key: "done", label: "Done", statuses: ["delivered", "refunded", "cancelled"] },
  { key: "all", label: "All", statuses: null },
] as const;

const STATUS: Record<string, { text: string; tone: "" | "go" | "stop" | "warn" }> = {
  paid: { text: "Paid, to pack", tone: "go" },
  cod_placed: { text: "Cash on delivery, to pack", tone: "go" },
  packed: { text: "Packed", tone: "" },
  shipped: { text: "Shipped", tone: "" },
  delivered: { text: "Delivered", tone: "stop" },
  needs_refund: { text: "Refund needed", tone: "warn" },
  refunded: { text: "Refunded", tone: "stop" },
  cancelled: { text: "Cancelled", tone: "stop" },
};

const when = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireAdmin("/admin/orders");
  const tabKey = (await searchParams).tab;
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];
  const store = getStore();
  let orders: Order[] = [];
  let failed = false;
  if (store) {
    try { orders = await store.recentOrders(200); } catch { failed = true; }
  }
  const shown = tab.statuses ? orders.filter((o) => (tab.statuses as readonly string[]).includes(o.status)) : orders;
  const ships = await data()?.shipments(shown.map((o) => o.id)).catch(() => ({})) ?? {};
  const count = (t: (typeof TABS)[number]) => (t.statuses ? orders.filter((o) => (t.statuses as readonly string[]).includes(o.status)).length : orders.length);

  return (
    <AdminFrame current="/admin/orders" email={user.email}>
      <h1>Orders</h1>
      <nav className="adm-tabs" aria-label="Order status">
        {TABS.map((t) => (
          <Link key={t.key} href={`/admin/orders?tab=${t.key}`} aria-current={t.key === tab.key ? "page" : undefined}>{t.label} ({count(t)})</Link>
        ))}
      </nav>
      {!store && <p className="adm-msg err">Orders show here once the database secrets are added in Cloudflare (docs/ADMIN.md, step 3).</p>}
      {failed && <p className="adm-msg err">The orders didn't load. If customer details are encrypted, check that PII_KEY is set in Cloudflare.</p>}
      {store && !failed && shown.length === 0 && <p className="adm-empty">No orders here.</p>}
      {shown.map((o) => {
        const s = STATUS[o.status] ?? { text: o.status, tone: "" };
        const ship = (ships as Record<string, { courier: string | null; tracking: string | null }>)[o.id];
        return (
          <article key={o.id} className="adm-card adm-order">
            <header>
              <b>{o.id}</b>
              <span className={`adm-chip ${s.tone}`}>{s.text}</span>
            </header>
            <div className="who">{when(o.createdAt)} · {o.payment === "cod" ? "Cash on delivery" : "Paid online"} · <b>{inr(o.quote.total)}</b></div>
            <ul className="adm-list">
              {groupIds(o.items.map((it) => it.id)).map(({ id, qty }) => {
                const it = o.items.find((x) => x.id === id)!;
                return <li key={id}><span>{qty > 1 ? `${qty} × ` : ""}{it.brand} {it.title}, {sizeLabel(it.size, getProduct(it.id))}{it.fix ? " + fix" : ""}</span><span className="n">{inr(it.price * qty)}</span></li>;
              })}
            </ul>
            <div className="who">
              {o.address.name} · <a href={`tel:+91${o.phone}`}>{o.phone}</a><br />
              {o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ""}, {o.address.city}, {o.address.state} {o.address.pincode}
            </div>
            {ship?.tracking && <div className="who">Sent with {ship.courier}, tracking {ship.tracking}</div>}
            <OrderActions id={o.id} status={o.status} />
          </article>
        );
      })}
    </AdminFrame>
  );
}
