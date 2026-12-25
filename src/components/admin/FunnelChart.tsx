import type { Funnel } from "@/lib/server/admin/data";

const STEPS: { key: keyof Funnel; label: string }[] = [
  { key: "visitors", label: "Visited the shop" },
  { key: "viewed_piece", label: "Opened a piece" },
  { key: "added_to_bag", label: "Added to bag" },
  { key: "opened_checkout", label: "Opened checkout" },
  { key: "pressed_pay", label: "Pressed Pay" },
  { key: "placed", label: "Placed an order" },
];

const pct = (n: number, of: number) => (of > 0 ? Math.round((100 * n) / of) : 0);

/**
 * Where shoppers stop, from first visit to a placed order. Plain bars, widths relative to visitors. The biggest drop
 * between two steps is named under the bars, because that is the step worth fixing first.
 */
export function FunnelChart({ f }: { f: Funnel }) {
  const counts = STEPS.map((s) => Number(f[s.key]) || 0);
  const top = counts[0] ?? 0;
  if (top === 0) return <p className="adm-empty">No visits counted in this range yet, so there is no funnel to show.</p>;

  // the biggest share lost between two steps that both have a count
  let worst: { from: string; to: string; lost: number; before: number; share: number } | null = null;
  for (let i = 1; i < STEPS.length; i++) {
    const before = counts[i - 1]!;
    const lost = Math.max(0, before - counts[i]!);
    const share = before > 0 ? lost / before : 0;
    if (lost > 0 && (!worst || share > worst.share)) worst = { from: STEPS[i - 1]!.label, to: STEPS[i]!.label, lost, before, share };
  }
  const stops = [
    { n: f.closed_payment, text: "closed the payment window without paying" },
    { n: f.payment_failed, text: "had a payment fail" },
    { n: f.outside_area, text: "typed a pincode outside Karnataka" },
  ].filter((x) => x.n > 0);

  return (
    <div className="adm-funnel">
      <ol>
        {STEPS.map((s, i) => {
          const n = counts[i]!;
          const prev = i > 0 ? counts[i - 1]! : null;
          return (
            <li key={s.key}>
              <span className="adm-funnel-label">{s.label}</span>
              <span className="adm-funnel-track" aria-hidden="true"><span style={{ width: `${Math.max(n > 0 ? 2 : 0, pct(n, top))}%` }} /></span>
              <span className="adm-funnel-n">
                <b>{n}</b>
                {prev !== null && <small>{prev > 0 ? `${pct(n, prev)}% of the step before` : "–"}</small>}
              </span>
            </li>
          );
        })}
      </ol>
      {worst && (
        <p className="adm-funnel-worst">
          Biggest drop: <b>{worst.lost}</b> of {worst.before} people stopped between <b>{worst.from.toLowerCase()}</b> and <b>{worst.to.toLowerCase()}</b>.
        </p>
      )}
      {stops.length > 0 && (
        <ul className="adm-funnel-stops">
          {stops.map((x) => <li key={x.text}><b>{x.n}</b> {x.n === 1 ? "person" : "people"} {x.text}</li>)}
        </ul>
      )}
      <p className="adm-funnel-note">Each person counts once a day per step, with no cookies. Orders are counted as orders, so a buyer who comes back the next day to pay still shows up here.</p>
    </div>
  );
}
