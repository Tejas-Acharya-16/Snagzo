import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { CrumbLd } from "@/components/JsonLd";
import { ReviewsBand } from "@/components/Reviews";
import { PromiseBand } from "@/components/PromiseBand";
import Link from "next/link";
import { GUARANTEE } from "@/content/guarantee";
import { ShieldIcon } from "@/components/GuaranteeBadge";
import { site } from "@/config/site";

export const metadata: Metadata = {
  ...pageMeta({
    title: "Snagzo Guarantee: original, exactly as shown",
    description: "Original brand pieces, exactly as shown, with a stitch guarantee from Snagzo. Full refund if we get it wrong.",
    path: "/guarantee",
  }),
};

export default function Guarantee() {
  return (
    <>
    <div className="wrap page narrow">
      <CrumbLd trail={[{ name: "Snagzo Guarantee", path: "/guarantee" }]} />
      <div className="g-hero">
        <ShieldIcon size={56} />
        <h1>{GUARANTEE.name}</h1>
      </div>
      <p className="lede">You are buying an original brand piece with brand-made quality: the same fabric, stitching and fit as the full-price piece. The only difference is one small flaw that we show you before you pay. Here is what we promise on top of that.</p>
      <ol className="g-points">
        {GUARANTEE.points.map((x) => (
          <li key={x.h}>
            <h2>{x.h}</h2>
            <p>{x.p}</p>
          </li>
        ))}
      </ol>
      <h2>How to claim</h2>
      <p>
        Write to us with your order number and a few photos
        {site.email ? <> at <a href={`mailto:${site.email}`}>{site.email}</a></> : null}. We reply within 48 hours, arrange the pickup, and refund to the way you paid within {site.returns.refundDays} working days after the piece reaches us.
      </p>
      <h2>The small print</h2>
      <ul className="plain">
        {GUARANTEE.fine.map((f) => <li key={f}>{f}</li>)}
      </ul>
      <p><Link href="/policies/returns" className="text-link">Returns policy</Link></p>
      {!site.policiesReviewed && <p className="draft">Draft. The guarantee periods are waiting for the owner&apos;s approval.</p>}
    </div>
    <ReviewsBand compact />
    <PromiseBand />
    </>
  );
}
