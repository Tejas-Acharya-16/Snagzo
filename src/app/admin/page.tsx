import Link from "next/link";
import type { Metadata } from "next";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { DailyChart } from "@/components/admin/DailyChart";
import { FunnelChart } from "@/components/admin/FunnelChart";
import { requireAdmin } from "@/lib/server/admin/guard";
import { data } from "@/lib/server/admin/service";
import { indiaDay, type Dashboard, type Funnel } from "@/lib/server/admin/data";
import { allProducts } from "@/lib/products";
import { inr } from "@/lib/pricing";
import { testMode } from "@/config/site";
import { sizeLabel } from "@/lib/sizeNumber";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard" };

const RANGES = [1, 7, 30, 90] as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function rangeLabel(days: number) {
  return days === 1 ? "Today" : `Last ${days} days`;
}

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const user = await requireAdmin("/admin");
  const asked = Number((await searchParams).days);
  const days = (RANGES as readonly number[]).includes(asked) ? asked : 7;
  const to = indiaDay();
  const from = indiaDay(Date.now() - (days - 1) * 86_400_000);

  const d = data();
  let dash: Dashboard | null = null;
  let counts: Record<string, number> = {};
  let failed = false;
  let funnel: Funnel | null = null;
  let funnelMissing = false;
  if (d) {
    // the funnel loads on its own, so the rest of the page still works if migration 009 has not been run yet
    const funnelLoad = d.funnel(from, to).then((f) => { funnel = f; }, () => { funnelMissing = true; });
    try {
      [dash, counts] = await Promise.all([d.dashboard(from, to), d.stockCounts()]);
    } catch {
      failed = true;
    }
    await funnelLoad;
  }

  const products = allProducts(false);
  const name = (id: string) => {
    const p = products.find((x) => x.id === id);
    return p ? `${p.brand} ${p.title}, ${sizeLabel(p.size, p)}` : id;
  };
  const low = products.filter((p) => p.status === "available" && (counts[p.id] ?? 99) <= 2);
  const conversion = dash && dash.visitors > 0 ? (100 * dash.orders) / dash.visitors : null;
  const githubReady = testMode || Boolean(process.env.GITHUB_TOKEN);

  return (
    <AdminFrame current="/admin" email={user.email}>
      <h1>Dashboard</h1>
      <nav className="adm-tabs" aria-label="Date range">
        {RANGES.map((r) => (
          <Link key={r} href={`/admin?days=${r}`} aria-current={r === days ? "page" : undefined}>{rangeLabel(r)}</Link>
        ))}
      </nav>

      {(!d || !githubReady) && (
        <div className="adm-card adm-section">
          <h3>Finish setting up</h3>
          <ul className="adm-setup">
            {!d && <li>Visitors, orders and stock counts start once the database secrets are added in Cloudflare (docs/ADMIN.md, step 3).</li>}
            {!githubReady && <li>Saving products needs the GITHUB_TOKEN secret in Cloudflare (docs/ADMIN.md, step 4).</li>}
          </ul>
        </div>
      )}
      {failed && <p className="adm-msg err">The numbers didn't load. Has migration 008 been run in Supabase? (docs/ADMIN.md, step 2)</p>}

      {dash && (
        <>
          <div className="adm-grid four">
            <div className="adm-card adm-stat"><b>{dash.visitors}</b><span>Visitors</span><small>each person once a day</small></div>
            <div className="adm-card adm-stat"><b>{dash.views}</b><span>Page views</span></div>
            <div className="adm-card adm-stat"><b>{dash.orders}</b><span>Orders</span><small>{dash.prepaid} paid online, {dash.cod} cash on delivery</small></div>
            <div className="adm-card adm-stat"><b>{inr(dash.revenue)}</b><span>Sales</span><small>{dash.orders ? `${inr(Math.round(dash.revenue / dash.orders))} per order` : "no orders yet"}</small></div>
          </div>
          <div className="adm-grid" style={{ marginTop: 12 }}>
            <div className="adm-card adm-stat"><b>{conversion === null ? "–" : `${conversion.toFixed(1)}%`}</b><span>Visitors who ordered</span></div>
            <div className="adm-card adm-stat"><b>{dash.devices.phone ?? 0}</b><span>On a phone</span><small>{dash.devices.computer ?? 0} on a computer, {dash.devices.tablet ?? 0} on a tablet</small></div>
            <div className="adm-card adm-stat"><b>{dash.views && dash.visitors ? (dash.views / dash.visitors).toFixed(1) : "–"}</b><span>Pages per visitor</span></div>
          </div>

          <section className="adm-card" style={{ marginTop: 12 }} aria-labelledby="funnel-h">
            <h3 id="funnel-h">Where shoppers stop</h3>
            {funnel ? <FunnelChart f={funnel} /> : (
              <p className="adm-empty">{funnelMissing ? "The drop-off funnel needs migration 009 in Supabase." : "No funnel numbers yet."}</p>
            )}
          </section>

          <div className="adm-card" style={{ marginTop: 12 }}>
            <h3>{rangeLabel(days)}</h3>
            {dash.views === 0 && dash.orders === 0
              ? <p className="adm-empty">No visits counted yet in this range. Visits count from the day the admin page went live.</p>
              : <DailyChart daily={dash.daily} />}
          </div>

          <div className="adm-two">
            <section className="adm-card">
              <h3>Most viewed pieces</h3>
              {dash.pieces_viewed.length ? (
                <ul className="adm-list">{dash.pieces_viewed.map((x) => (
                  <li key={x.id}><span>{name(x.id)}</span><span className="n">{plural(x.visitors, "person", "people")}, {plural(x.views, "view")}</span></li>
                ))}</ul>
              ) : <p className="adm-empty">No piece pages viewed yet.</p>}
            </section>
            <section className="adm-card">
              <h3>Most ordered pieces</h3>
              {dash.pieces_ordered.length ? (
                <ul className="adm-list">{dash.pieces_ordered.map((x) => (
                  <li key={x.id}><span>{name(x.id)}</span><span className="n">{x.orders}</span></li>
                ))}</ul>
              ) : <p className="adm-empty">No orders in this range yet.</p>}
            </section>
            <section className="adm-card">
              <h3>Where visitors came from</h3>
              {dash.referrers.length ? (
                <ul className="adm-list">{dash.referrers.map((x) => (
                  <li key={x.host}><span>{x.host}</span><span className="n">{x.visitors}</span></li>
                ))}</ul>
              ) : <p className="adm-empty">Everyone so far typed the address or opened a saved link.</p>}
            </section>
            <section className="adm-card">
              <h3>Top pages</h3>
              {dash.pages.length ? (
                <ul className="adm-list">{dash.pages.map((x) => (
                  <li key={x.path}><span>{x.path}</span><span className="n">{x.views}</span></li>
                ))}</ul>
              ) : <p className="adm-empty">No pages viewed yet.</p>}
            </section>
          </div>
        </>
      )}

      <section className="adm-card" style={{ marginTop: 12 }}>
        <h3>Running low</h3>
        {low.length ? (
          <ul className="adm-list">{low.map((p) => (
            <li key={p.id}><span>{p.brand} {p.title}, {sizeLabel(p.size, p)}</span><span className="n">{counts[p.id]} left</span></li>
          ))}</ul>
        ) : <p className="adm-empty">Nothing is down to 2 or fewer. Sizes without a count are not checked.</p>}
        <p style={{ margin: "10px 0 0" }}><Link href="/admin/products">Manage products and stock</Link></p>
      </section>
    </AdminFrame>
  );
}
