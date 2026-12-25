import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { CrumbLd } from "@/components/JsonLd";
import Link from "next/link";
import { GRADES, GRADE_ORDER, inr, priceFor } from "@/lib/pricing";
import { HeroExplorer } from "@/components/HeroExplorer";

export const metadata: Metadata = {
  ...pageMeta({
    title: "How we grade flaws: small, medium, large",
    description: `How we grade a flaw as small, medium or large, how each is measured, and what each costs: ${GRADES.small.min} to ${GRADES.large.max}% off the tag price.`,
    path: "/grades",
  }),
};

export default function Grades() {
  return (
    <div className="wrap page narrow">
      <CrumbLd trail={[{ name: "How we grade flaws", path: "/grades" }]} />
      <h1>How we grade flaws</h1>
      <p className="lede">Grades are about size and place, not our opinion. We measure the flaw, photograph it next to a ruler or a coin, and write the size in the listing.</p>

      <figure className="ruler">
        <svg viewBox="0 0 640 124" role="img" aria-labelledby="ruler-t">
          <title id="ruler-t">Flaw size scale: under 1 cm is small, 1 to 3 cm is medium, over 3 cm is large.</title>
          <rect x="0" y="32" width="120" height="44" fill="#E5E8DE" />
          <rect x="120" y="32" width="240" height="44" fill="#DDEFA0" />
          <rect x="360" y="32" width="280" height="44" fill="#C8F135" />
          <rect x="0" y="32" width="640" height="44" fill="none" stroke="#0D100E" strokeWidth="2" />
          {Array.from({ length: 51 }, (_, i) => (
            <line key={i} x1={i * 12} x2={i * 12} y1="32" y2={i % 10 === 0 ? 58 : i % 5 === 0 ? 48 : 40} stroke="#0D100E" strokeWidth={i % 10 === 0 ? 2 : 1} />
          ))}
          <line x1="120" x2="120" y1="26" y2="84" stroke="#0D100E" strokeWidth="3" strokeDasharray="4 4" />
          <line x1="360" x2="360" y1="26" y2="84" stroke="#0D100E" strokeWidth="3" strokeDasharray="4 4" />
          <text x="120" y="20" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0D100E">1 cm</text>
          <text x="360" y="20" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0D100E">3 cm</text>
          <text x="60" y="112" textAnchor="middle" fontSize="24" fontWeight="700" fill="#0D100E">Small</text>
          <text x="240" y="112" textAnchor="middle" fontSize="24" fontWeight="700" fill="#0D100E">Medium</text>
          <text x="500" y="112" textAnchor="middle" fontSize="24" fontWeight="700" fill="#0D100E">Large</text>
        </svg>
        <figcaption>Size is only half of it: a flaw in a spot you see when you wear the piece moves up a grade.</figcaption>
      </figure>

      {GRADE_ORDER.map((g) => (
        <section key={g} className="grade-sec" aria-labelledby={`g-${g}`}>
          <h2 id={`g-${g}`}>{GRADES[g].label}: {GRADES[g].min} to {GRADES[g].max}% off</h2>
          <p>{GRADES[g].rule}</p>
          <p className="muted">Examples: {GRADES[g].example}</p>
          <p>A shirt with {inr(2499)} on the tag costs {inr(priceFor(2499, GRADES[g].max))} to {inr(priceFor(2499, GRADES[g].min))}.</p>
        </section>
      ))}

      <h2>Inside or outside</h2>
      <p>Every flaw is marked <strong>inside</strong> or <strong>outside</strong>. Inside means it is on the inner side of the fabric, like an inner seam, the lining or inside a hem, so nobody sees it when you wear the piece. Outside means it is on the face of the fabric.</p>

      <h2>Try it</h2>
      <div className="grades-try"><HeroExplorer /></div>

      <h2>What the percentage applies to</h2>
      <p>Some pieces are sold at one set price instead, and then the page shows only that price, with no tag price and no percentage. The grade still tells you how big the flaw is.</p>
      <p>When a piece shows its tag price, the percentage is off the price printed on the original tag (MRP) of that piece. Inside each grade&apos;s range we set the exact discount per piece: a bigger or more visible flaw gets more off. Prices end in 9 and are rounded down, so you always get at least the discount we show. If a piece has more than one flaw, the biggest flaw sets the grade.</p>

      <h2>What we do not list</h2>
      <p>Pieces with a smell, mould or a stain we cannot identify. Underwear and innerwear. Anything we cannot show a brand label for.</p>

      <p>New to this? Read <Link href="/factory-seconds" className="text-link">what a factory second is</Link>, or see <Link href="/faq" className="text-link">common questions</Link>.</p>

      <p><Link className="btn" href="/shop">See the rack</Link></p>
    </div>
  );
}
