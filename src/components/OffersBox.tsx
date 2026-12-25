import Link from "next/link";
import { liveCoupons, offers } from "@/config/offers";
import { UntilEnd } from "./UntilEnd";
import { CopyCode } from "./CopyCode";

/** "Available offers" under the price, like the big shopping apps. Only offers that are switched on in src/config/offers.ts. */
export function OffersBox() {
  const lines = [
    ...(offers.multiBuy.active ? [{ k: "multi", text: `${offers.multiBuy.label}. Applied in the bag.` }] : []),
    ...liveCoupons().map((c) => ({ k: c.code, text: `Code ${c.code}: ${c.label}.`, endsAt: c.endsAt, code: c.code })),
  ];
  if (lines.length === 0) return null;
  return (
    <section className="offers-box" aria-labelledby="offers-h">
      <h2 id="offers-h">Available offers</h2>
      <ul>
        {lines.slice(0, 4).map((l) => (
          <UntilEnd key={l.k} endsAt={"endsAt" in l ? l.endsAt : undefined}>
            <li><span className="offer-tag" aria-hidden="true">%</span><span>{l.text}</span>{"code" in l && l.code && <CopyCode code={l.code} />}</li>
          </UntilEnd>
        ))}
      </ul>
      <Link href="/offers" className="text-link small">All offers and terms</Link>
    </section>
  );
}
