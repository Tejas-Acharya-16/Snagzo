import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { problemMessage, rupees, shortDay } from "../lib/format";
import { useDashboardQuery } from "../services/api";
import type { DashboardDay, Totals } from "../services/types";
import { Empty, ErrorNote, Loading, PageTitle } from "../components/ui";

function TotalsRow({ label, t }: { label: string; t: Totals }) {
  return (
    <tr className="border-b border-dashed border-ink/25 last:border-0">
      <th scope="row" className="py-3 pr-4 text-left font-semibold">{label}</th>
      <td className="tabular py-3 pr-4 text-right">{t.orders}</td>
      <td className="tabular py-3 pr-4 text-right">{t.pieces}</td>
      <td className="tabular py-3 text-right font-display text-xl font-extrabold">{rupees(t.revenue)}</td>
    </tr>
  );
}

function DayTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  const d = payload?.[0]?.payload as DashboardDay | undefined;
  if (!active || !d) return null;
  return (
    <div className="rounded-md border border-ink bg-white px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold">{shortDay(d.day)}</p>
      <p className="tabular">{rupees(d.revenue)} from {d.orders} {d.orders === 1 ? "order" : "orders"}</p>
      <p className="tabular text-muted">Prepaid {rupees(d.prepaidRevenue)}</p>
      <p className="tabular text-muted">Cash on delivery {rupees(d.codRevenue)}</p>
    </div>
  );
}

export function DashboardPage() {
  const { data, isLoading, error } = useDashboardQuery(undefined, { pollingInterval: 60_000 });

  if (isLoading) return <Loading />;
  if (!data) return <ErrorNote message={problemMessage(error)} />;

  const q = data.queue;
  const queue = [
    { n: q.toPack, label: "to pack", to: "/orders?tab=pack" },
    { n: q.toShip, label: "to ship", to: "/orders?tab=ship" },
    { n: q.inTransit, label: "on the way", to: "/orders?tab=transit" },
    { n: q.refundsDue, label: "refunds due", to: "/orders?tab=refunds" },
    { n: q.reviewsPending, label: "reviews to check", to: "/reviews" },
    { n: q.referralRewardsDue, label: "referral rewards to send", to: "/referrals" },
  ];
  const hasSales = data.days.some((d) => d.orders > 0);

  return (
    <>
      <PageTitle>Today at Snagzo</PageTitle>

      <section aria-labelledby="queue" className="mb-10">
        <h2 id="queue" className="sr-only">Work waiting</h2>
        <ul className="flex flex-wrap gap-2">
          {queue.map((item) => (
            <li key={item.label}>
              <Link
                to={item.to}
                className={`inline-flex items-baseline gap-2 rounded-full px-4 py-2 ${item.n > 0 ? "bg-ink text-paper" : "border border-ink/25 text-muted"}`}
              >
                <span className={`tabular font-display text-xl font-extrabold ${item.n > 0 ? "text-lime" : ""}`}>{item.n}</span>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="sales" className="mb-10">
        <h2 id="sales" className="mb-3 text-2xl">Sales</h2>
        <table className="w-full max-w-xl text-sm">
          <thead className="text-muted">
            <tr>
              <th className="pb-2 text-left font-normal"><span className="sr-only">Period</span></th>
              <th className="pb-2 pr-4 text-right font-normal">Orders</th>
              <th className="pb-2 pr-4 text-right font-normal">Pieces</th>
              <th className="pb-2 text-right font-normal">Revenue</th>
            </tr>
          </thead>
          <tbody>
            <TotalsRow label="Today" t={data.today} />
            <TotalsRow label="Last 7 days" t={data.last7} />
            <TotalsRow label="Last 30 days" t={data.last30} />
          </tbody>
        </table>
      </section>

      <section aria-labelledby="daily">
        <h2 id="daily" className="mb-1 text-2xl">Revenue per day, last 30 days</h2>
        <p className="mb-4 text-sm text-muted">Paid and cash-on-delivery orders, by the day they were placed (India time).</p>
        {hasSales ? (
          <>
            <div className="h-64 w-full" role="img" aria-label="Bar chart of revenue per day. The table below has the same numbers.">
              <ResponsiveContainer>
                <BarChart data={data.days} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
                  <CartesianGrid vertical={false} stroke="#0d100e" strokeOpacity={0.1} />
                  <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: "#545a51", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "#0d100e", strokeOpacity: 0.3 }} minTickGap={24} />
                  <YAxis tickFormatter={(v: number) => rupees(v)} tick={{ fill: "#545a51", fontSize: 12 }} tickLine={false} axisLine={false} width={72} />
                  <Tooltip content={DayTooltip} cursor={{ fill: "#0d100e", fillOpacity: 0.06 }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#0d100e" radius={[4, 4, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer underline underline-offset-4">Show as a table</summary>
              <table className="mt-2 w-full max-w-xl">
                <thead className="text-muted">
                  <tr><th className="text-left font-normal">Day</th><th className="text-right font-normal">Orders</th><th className="text-right font-normal">Prepaid</th><th className="text-right font-normal">Cash on delivery</th></tr>
                </thead>
                <tbody>
                  {data.days.filter((d) => d.orders > 0).map((d) => (
                    <tr key={d.day} className="tabular border-t border-dashed border-ink/20">
                      <td>{shortDay(d.day)}</td><td className="text-right">{d.orders}</td><td className="text-right">{rupees(d.prepaidRevenue)}</td><td className="text-right">{rupees(d.codRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ) : (
          <Empty title="No sales in the last 30 days yet.">The chart fills in as paid and cash-on-delivery orders come in.</Empty>
        )}
        {data.eventLag > 50 ? (
          <p className="mt-4 text-sm text-muted">{data.eventLag} order updates are still being counted; numbers catch up within a minute.</p>
        ) : null}
      </section>
    </>
  );
}
