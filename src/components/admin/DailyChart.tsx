import type { Dashboard } from "@/lib/server/admin/data";

/** Visitors (dark bars) and orders (lime bars) per day. Plain SVG, no chart library. */
export function DailyChart({ daily }: { daily: Dashboard["daily"] }) {
  const W = 640, H = 180, top = 10, bottom = 22;
  const maxV = Math.max(1, ...daily.map((d) => d.visitors));
  const maxO = Math.max(1, ...daily.map((d) => d.orders));
  const step = W / Math.max(daily.length, 1);
  const bw = Math.max(2, step * 0.42);
  const h = (n: number, max: number) => ((H - top - bottom) * n) / max;
  const label = (day: string) => `${Number(day.slice(8, 10))}/${Number(day.slice(5, 7))}`;
  const every = Math.ceil(daily.length / 10);
  return (
    <figure style={{ margin: 0 }}>
      <svg className="adm-chart" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`Visitors and orders per day, ${daily.length} days. Most visitors in a day: ${maxV}.`}>
        {daily.map((d, i) => {
          const x = i * step + step * 0.08;
          const hv = h(d.visitors, maxV);
          const ho = h(d.orders, maxO);
          return (
            <g key={d.day}>
              <title>{`${label(d.day)}: ${d.visitors} visitors, ${d.views} views, ${d.orders} orders`}</title>
              <rect className="v" x={x} y={H - bottom - hv} width={bw} height={hv} />
              <rect className="o" x={x + bw} y={H - bottom - ho} width={bw} height={ho} />
              {i % every === 0 && <text x={x} y={H - 6}>{label(d.day)}</text>}
            </g>
          );
        })}
      </svg>
      <figcaption className="adm-key">
        <span><i style={{ background: "var(--ink)" }} />Visitors (tallest day {maxV})</span>
        <span><i style={{ background: "var(--lime)", outline: "1px solid var(--ink)" }} />Orders (tallest day {maxO})</span>
      </figcaption>
    </figure>
  );
}
