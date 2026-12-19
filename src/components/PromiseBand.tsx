import { site } from "@/config/site";

/** The trust points under the promise. Icons are simple line drawings. */
const TRUST: { t: string; d: string; icon: string }[] = [
  { t: "Original brands", d: "Label in every photo", icon: "M4 5h9l7 7-8 8-8-8V5Zm4 4h.01" },
  { t: "Flaw shown first", d: "Size and close-up before you pay", icon: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" },
  { t: "120-minute delivery", d: "In Bengaluru", icon: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-12v4l2.5 2M9 2h6" },
  { t: "Snagzo Guarantee", d: "On every piece", icon: "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Zm-3.5 9 2.5 2.5 4.5-5" },
];

/**
 * "Trust us." with the four promises. On the home page and the main browsing pages (owner, 19 Dec).
 * compact: smaller heading, for checkout, where it should reassure without pulling attention from paying.
 */
export function PromiseBand({ compact = false }: { compact?: boolean }) {
  return (
    <section className={compact ? "promise compact" : "promise"} aria-labelledby="promise-h">
      <div className="wrap">
        <h2 id="promise-h">{site.promise.head} <span>{site.promise.sub}</span></h2>
        <ul className="trust">
          {TRUST.map((x) => (
            <li key={x.t}>
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={x.icon} /></svg>
              <p><strong>{x.t === "120-minute delivery" ? `${site.shipping.express.minutes}-minute delivery` : x.t}</strong>{x.d === "In Bengaluru" ? `In ${site.shipping.express.area}` : x.d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
