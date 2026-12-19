import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { ReviewsBand } from "@/components/Reviews";
import { PromiseBand } from "@/components/PromiseBand";
import Link from "next/link";
import { offers, liveCoupons } from "@/config/offers";

export const metadata: Metadata = pageMeta({ title: "Offers and coupons on branded clothes", description: "Snagzo offers: buy 3 and save more, live coupons, and refer and earn.", path: "/offers" });

export default function Offers() {
  const coupons = liveCoupons();
  return (
    <>
    <div className="wrap page narrow">
      <h1>Offers</h1>
      <p className="lede">On top of 70 to 90% off the tag price. All offers are checked at checkout, and the final price is shown before you pay.</p>

      {offers.multiBuy.active && (
        <section className="offer-card">
          <h2>{offers.multiBuy.label}</h2>
          <p>Put any {offers.multiBuy.minItems} or more pieces in your bag and {offers.multiBuy.extraPercent}% comes off the whole bag. No code needed.</p>
        </section>
      )}

      {coupons.length > 0 && (
        <section className="offer-card">
          <h2>Coupon codes</h2>
          <ul className="coupon-list static">
            {coupons.map((c) => (
              <li key={c.code}><strong>{c.code}</strong> <span>{c.label}.{c.firstOrderOnly ? " First order only." : ""}</span></li>
            ))}
          </ul>
          <p className="muted small">One code per order. Codes work together with the buy-{offers.multiBuy.minItems} offer.</p>
        </section>
      )}

      {offers.referral.active && (
        <section className="offer-card">
          <h2>Refer and earn ₹{offers.referral.referrerReward}</h2>
          <p>After your first order you get a code to share. Friends get ₹{offers.referral.friendDiscount} off their first order of ₹{offers.referral.friendMinSubtotal} or more. <Link href="/refer">How it works</Link></p>
        </section>
      )}

      <section className="offer-card">
        <h2>Bank offers</h2>
        {offers.bank.length > 0 ? (
          <ul className="plain">{offers.bank.map((b) => <li key={b.label}><strong>{b.bank}:</strong> {b.label}. {b.terms}</li>)}</ul>
        ) : (
          <p className="muted">No bank offers right now. When a bank offer runs, it shows here and on the payment page.</p>
        )}
      </section>

      <p className="draft">Draft. Offer amounts and terms are waiting for the owner&apos;s approval.</p>
    </div>
    <ReviewsBand compact />
    <PromiseBand />
    </>
  );
}
