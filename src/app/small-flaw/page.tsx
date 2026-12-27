import type { Metadata } from "next";
import Link from "next/link";
import { articleJsonLd, breadcrumbJsonLd, graphOf, ldJson, pageMeta } from "@/lib/seo";
import { GRADES, GRADE_ORDER, inr, priceFor } from "@/lib/pricing";
import { site } from "@/config/site";

// A plain guide to small-flaw pieces (the owner asked, 27 Dec 2026, that the store never says "factory second"). Each section opens with a question and a short answer that can be
// quoted on its own (search snippets and AI answers lift the first sentences), then the detail.
// Facts about Snagzo come from config and other pages; facts about the trade are general and kept modest.

const PATH = "/small-flaw";
const TITLE = "Why one small flaw costs less: branded small-flaw pieces explained";
const DESCRIPTION = "What a small-flaw piece is, why it costs 70 to 90% less, how they differ from first copies, thrift and export surplus, and how to check one is original.";
/** Set by hand when the text changes. */
const PUBLISHED = "2026-12-25";
const MODIFIED = "2026-12-27";

export const metadata: Metadata = pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH, type: "article" });

const COMPARE: [string, string, string, string][] = [
  ["Small-flaw piece", "Yes, the brand's own piece", "New, never worn", "Has a flaw, often small"],
  ["First copy", "No, a copy made to look like the brand", "New", "Fabric and fit are not the brand's"],
  ["Thrift or second-hand", "Usually yes", "Worn before", "Wear depends on the last owner"],
  ["Export surplus", "Often yes: extra or leftover pieces from an export order", "New", "Some have no flaw, some have one"],
];

export default function SmallFlaw() {
  const offLow = Math.min(...GRADE_ORDER.map((g) => GRADES[g].min));
  const offHigh = Math.max(...GRADE_ORDER.map((g) => GRADES[g].max));
  const ex = site.shipping.express;
  const ld = graphOf(
    articleJsonLd({ headline: TITLE, description: DESCRIPTION, path: PATH, published: PUBLISHED, modified: MODIFIED, about: "Small-flaw branded clothing" }),
    breadcrumbJsonLd([{ name: "Why one small flaw costs less", path: PATH }]),
  );

  return (
    <article className="wrap page narrow guide">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <h1>Why one small flaw costs less</h1>
      <p className="lede">
        A small-flaw piece is a new piece of clothing that a brand&apos;s factory set aside because of a small flaw, like a snag, a slipped stitch or a faint mark.
        It is the brand&apos;s own piece, never worn, but it cannot go to the brand&apos;s shelves at full price, so it is sold at a big discount instead.
      </p>
      <p className="muted small">By {site.name}, Bengaluru. Updated <time dateTime={MODIFIED}>27 December 2026</time>.</p>

      <h2>Why is a small-flaw piece so cheap?</h2>
      <p>
        Because a brand will not sell a flawed piece at its full price. Flawed pieces leave the factory in bulk lots, and the discount pays for the flaw.
        At Snagzo the discount is {offLow} to {offHigh}% off the price on the original tag, set by how big the flaw is and where it is.
      </p>
      <ul className="plain">
        {GRADE_ORDER.map((g) => (
          <li key={g}><strong>{GRADES[g].label}, {GRADES[g].min} to {GRADES[g].max}% off:</strong> {GRADES[g].rule}</li>
        ))}
      </ul>
      <p>So a shirt with {inr(2499)} on the tag costs between {inr(priceFor(2499, offHigh))} and {inr(priceFor(2499, offLow))}. The <Link href="/grades">grading page</Link> shows how each flaw is measured.</p>

      <h2>Is a small-flaw piece the same as a first copy?</h2>
      <p>
        No. A first copy is a fake made to look like a brand, with its own fabric and stitching. A small-flaw piece is made by the brand, in its factory, to its pattern. The only difference from the full-price piece is the flaw.
      </p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Comparison table, scrolls sideways">
        <table className="compare">
          <caption>Small-flaw pieces compared with first copies, thrift and export surplus</caption>
          <thead>
            <tr><th scope="col">Kind</th><th scope="col">Original brand?</th><th scope="col">Worn before?</th><th scope="col">The catch</th></tr>
          </thead>
          <tbody>
            {COMPARE.map(([k, a, b, c]) => (
              <tr key={k}><th scope="row">{k}</th><td>{a}</td><td>{b}</td><td>{c}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>What kinds of flaws do these pieces have?</h2>
      <p>Mostly small ones that happen while sewing, dyeing or packing:</p>
      <ul className="plain">
        {GRADE_ORDER.map((g) => <li key={g}>{GRADES[g].label}: {GRADES[g].example}</li>)}
      </ul>
      <p>
        A flaw can be <strong>inside</strong> (on the inner side of the fabric, so nobody sees it when you wear the piece) or <strong>outside</strong> (on the face of the fabric). Inside flaws are the easiest to live with.
      </p>

      <h2>How do I know a small-flaw piece is original?</h2>
      <p>Check these before and after you buy:</p>
      <ol>
        <li>A clear photo of the brand label and the inside tags, on the listing itself.</li>
        <li>Stitching, fabric weight and fit that match the brand&apos;s full-price pieces.</li>
        <li>A seller who shows the flaw up close and states its size. A big discount with no flaw shown is a warning sign.</li>
        <li>A written promise. The <Link href="/guarantee">Snagzo Guarantee</Link> gives a full refund within {site.guarantee.originalDays} days if a piece is proven not to be original, with return shipping paid.</li>
      </ol>

      <h2>Are small-flaw pieces worth buying?</h2>
      <p>
        Often, yes. You get the brand&apos;s fabric and fit for a fraction of the price, and many flaws are hidden or easy to fix.
        They are a poor buy when the flaw sits on the front panel and bothers you, or when the size is a guess. Check the flaw photo and the flat measurements in cm against a piece you own.
      </p>

      <h2>Can I return a small-flaw piece?</h2>
      <p>
        At Snagzo, yes, if we sent the wrong size or the piece has a flaw we did not show. The flaw we photographed is not a reason to return, because the discount pays for it. The <Link href="/policies/returns">returns page</Link> has the full rules.
      </p>

      <h2>Buying small-flaw branded clothes in Bengaluru</h2>
      <p>
        Snagzo comes from a family stocklot business in Bengaluru that has bought surplus and flawed clothes from companies for about 20 years.
        We sell them one piece at a time, with the flaw shown before you pay. We deliver within {ex.minutes} minutes in {ex.area} (pincodes starting {ex.pincodePrefixes.join(", ")}) and in {site.shipping.karnatakaDays} across the rest of Karnataka.
      </p>
      <div className="actions">
        <Link href="/men" className="btn">Shop men</Link>
        <Link href="/women" className="btn btn-ghost">Shop women</Link>
      </div>
      <p className="small"><Link href="/faq" className="text-link">More questions and answers</Link></p>
    </article>
  );
}
