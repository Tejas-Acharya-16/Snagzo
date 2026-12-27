import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, faqJsonLd, graphOf, ldJson, pageMeta } from "@/lib/seo";
import { Faq } from "@/components/Faq";
import { FAQ, FAQ_GROUPS } from "@/content/faq";

const PATH = "/faq";

export const metadata: Metadata = pageMeta({
  title: "Questions about small-flaw pieces, flaws and returns",
  description: "Straight answers: why a small flaw makes a piece cheaper, how we grade flaws, how much you save, delivery in Bengaluru, returns and the Snagzo Guarantee.",
  path: PATH,
});

export default function FaqPage() {
  const ld = graphOf(faqJsonLd(FAQ, PATH), breadcrumbJsonLd([{ name: "Questions", path: PATH }]));
  return (
    <div className="wrap page narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <h1>Questions</h1>
      <p className="lede">Short answers to what people ask before they buy. New to flawed branded clothes? Start with <Link href="/small-flaw" className="text-link">why one small flaw costs less</Link>.</p>
      {FAQ_GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={`faq-${g.id}`} className="faq-group">
          <h2 id={`faq-${g.id}`}>{g.title}</h2>
          <Faq items={FAQ.filter((i) => i.group === g.id)} />
        </section>
      ))}
      <h2>More detail</h2>
      <ul className="plain">
        <li><Link href="/grades">How we grade flaws and set prices</Link></li>
        <li><Link href="/guarantee">The Snagzo Guarantee</Link></li>
        <li><Link href="/policies/returns">Returns and refunds</Link></li>
        <li><Link href="/policies/shipping">Shipping</Link></li>
        <li><Link href="/about">Where the pieces come from</Link></li>
      </ul>
    </div>
  );
}
