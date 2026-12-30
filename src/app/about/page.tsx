import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { CrumbLd, JsonLd } from "@/components/JsonLd";
import { site } from "@/config/site";
import { aboutJsonLd } from "@/lib/seo";
import { ReviewsBand } from "@/components/Reviews";
import { PromiseBand } from "@/components/PromiseBand";
import Link from "next/link";

export const metadata: Metadata = pageMeta({
  title: "About Snagzo: branded clothes with one small flaw, Bengaluru",
  description: "Where Snagzo comes from: original brand clothes with one flaw each, from a family stock business in Bengaluru, and what we promise.",
  path: "/about",
});

export default function About() {
  return (
    <>
    <div className="wrap page narrow">
      <CrumbLd trail={[{ name: "About Snagzo", path: "/about" }]} />
      <JsonLd data={aboutJsonLd()} />
      <h1>About Snagzo</h1>
      <p className="lede">Snagzo started in a stocklot shop.</p>
      <p>
        For about 20 years our family has bought surplus and flawed clothes from companies in bulk, and sold them on to other shops.
        Brand-name pieces with a small flaw are often pulled before they reach the shelf. The fabric, the stitching and the fit are still the brand&apos;s quality, and most of them are fine to wear.
      </p>
      <p>
        We sell them one piece at a time, to the person who will wear it, with the flaw shown up close so the price is fair for both sides.
      </p>
      <h2>Our promises</h2>
      <ul className="plain">
        <li>Original brand pieces only, with a photo of the brand label on every listing.</li>
        <li>No first copies and no thrifted clothes.</li>
        <li>Brand quality, checked by hand: every seam, stitch, button and zip, before a piece goes online.</li>
        <li>The <Link href="/guarantee">Snagzo Guarantee</Link>: original, exactly as shown, and a stitch guarantee. Our own promise, not the brand&apos;s warranty.</li>
        <li>Every flaw is photographed, measured and graded by the same rules, written on the <Link href="/grades">grading page</Link>.</li>
        <li>Reviews on this site are written by people who bought, and only with their yes.</li>
      </ul>
      <h2>Snagzo at a glance</h2>
      <dl className="facts">
        <div><dt>What it is</dt><dd>An online store that sells original brand clothes with one small flaw, shown before you buy, for much less than the tag price.</dd></div>
        <div><dt>Where</dt><dd>Bengaluru, Karnataka, India. Shipping across Karnataka first, India-wide next.</dd></div>
        <div><dt>Online since</dt><dd>December 2026</dd></div>
        <div><dt>Official website</dt><dd>{site.url.replace("https://", "")}</dd></div>
        {site.instagram && <div><dt>Instagram</dt><dd><a href={`https://www.instagram.com/${site.instagram}`} rel="noopener noreferrer me" target="_blank">@{site.instagram}</a></dd></div>}
        {site.email && <div><dt>Contact</dt><dd><a href={`mailto:${site.email}`}>{site.email}</a></dd></div>}
      </dl>
      <p className="muted">Other businesses and accounts with similar names, such as snagzo.com, are not connected to this store. Snagzo is also not affiliated with any brand it sells.</p>
    </div>
    <ReviewsBand compact />
    <PromiseBand />
    </>
  );
}
