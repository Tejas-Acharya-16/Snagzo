import Link from "next/link";
import { GUARANTEE } from "@/content/guarantee";

export const ShieldIcon = ({ size = 28 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6L12 3Z" />
    <path d="m8.8 12.2 2.2 2.2 4.3-4.6" />
  </svg>
);

/** Product page: Snagzo's own promise, right under the buy buttons. */
export function GuaranteeBadge() {
  return (
    <section className="guarantee-badge" aria-labelledby="g-badge-h">
      <ShieldIcon />
      <div>
        <h2 id="g-badge-h">{GUARANTEE.name}</h2>
        <ul>
          {GUARANTEE.points.map((x) => <li key={x.h}>{x.h}</li>)}
        </ul>
        <Link href="/guarantee" className="text-link">How the guarantee works</Link>
      </div>
    </section>
  );
}
