import type { Metadata } from "next";
import { ldJson, pageMeta, SITE_DESCRIPTION, storeJsonLd } from "@/lib/seo";
import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { Faq } from "@/components/Faq";
import { ReviewsBand } from "@/components/Reviews";
import { PromiseBand } from "@/components/PromiseBand";
import { inr } from "@/lib/pricing";
import { CATEGORIES, CATEGORY_LABEL, allProducts, brandSlug, fillRow, forGender, imageUrl, offOf, oneCardPerGroup, priceOf, type Gender, type Product } from "@/lib/products";
import { LOOK_ALT, look, lookSrcSet } from "@/lib/looks";
import { offers, liveCoupons, festive } from "@/config/offers";
import { FestiveBand } from "@/components/FestiveBand";
import { site } from "@/config/site";
import { BUDGETS } from "@/lib/budgets";
import { GUARANTEE } from "@/content/guarantee";
import { ShieldIcon } from "@/components/GuaranteeBadge";
import { Confetti } from "@/components/Confetti";
import { UntilEnd } from "@/components/UntilEnd";
import { OfferBar } from "@/components/OfferBar";
import { DropStrip } from "@/components/DropStrip";

/** Categories that have at least one piece for this gender, for the links under each banner. */
function cats(list: Product[], g: Gender) {
  const mine = list.filter((p) => forGender(p, g));
  return CATEGORIES.filter((c) => mine.some((p) => p.category === c)).map((c) => ({ c, label: CATEGORY_LABEL[c] }));
}

const QUALITY: [string, string][] = [
  ["The brand's own fabric and fit.", "No first copies. The label is in every photo."],
  ["Unworn.", "Factory surplus. Never second-hand."],
  ["Checked by hand.", "Every seam, stitch, button and zip."],
  ["The flaw, shown first.", "Its size, its place and a close-up."],
];

export const metadata: Metadata = pageMeta({ description: SITE_DESCRIPTION, path: "/" });

export default function Home() {
  const all = allProducts(site.showSamples);
  const available = all.filter((p) => p.status === "available");
  const fresh = fillRow(all, 8);
  // real pieces you can buy today
  const buyable = available.filter((p) => !p.sample);
  // a budget that shows the same pieces as the one before it adds nothing
  const budgets = BUDGETS.map((b) => ({ b, n: available.filter((p) => priceOf(p) <= b).length }))
    .filter((x, i, all) => x.n > 0 && (i === 0 || x.n !== all[i - 1]!.n));
  // sizes you can buy today (real pieces only), each counted once per model
  const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "3XL"];
  const sizeCounts = new Map<string, Set<string>>();
  for (const p of buyable) sizeCounts.set(p.size, (sizeCounts.get(p.size) ?? new Set()).add(p.group ?? p.id));
  const shopSizes = [...sizeCounts.entries()]
    .map(([size, models]) => ({ size, n: models.size }))
    .sort((x, y) => (SIZE_ORDER.indexOf(x.size) + 1 || 99) - (SIZE_ORDER.indexOf(y.size) + 1 || 99) || (Number(x.size) || 0) - (Number(y.size) || 0));
  const welcome = liveCoupons().find((c) => c.firstOrderOnly);
  const festiveCode = festive?.code;
  const festiveCoupon = festiveCode ? liveCoupons().find((c) => c.code === festiveCode) : undefined;
  // brands come from the pieces actually listed, so the page never names a brand we do not have
  const brandMap = new Map<string, { name: string; n: number; best: number }>();
  for (const p of all) {
    if (/^sample brand$/i.test(p.brand) || p.status === "reserved") continue;
    const k = brandSlug(p.brand);
    const cur = brandMap.get(k) ?? { name: p.brand, n: 0, best: 0 };
    const open = p.status === "available";
    brandMap.set(k, { name: p.brand, n: cur.n + (open ? 1 : 0), best: Math.max(cur.best, offOf(p) ?? 0) });
  }
  const brands = [...brandMap.entries()].sort((a, b) => b[1].n - a[1].n || b[1].best - a[1].best);
  const insideOnly = available.filter((p) => p.defects.every((d) => d.side === "inside"));
  // one tile per category, with the newest open piece's clean photo (face and fit show best)
  const catTiles = CATEGORIES.flatMap((c) => {
    const inCat = available.filter((p) => p.category === c);
    const first = inCat[0];
    return first ? [{ c, label: CATEGORY_LABEL[c], p: first }] : [];
  });
  // on a computer the wall is 5 wide with the big tile taking 2 rows; the last tile fills what is left of its row
  const small = Math.max(0, catTiles.length - 1);
  const allSpan = small < 8 ? 4 - (small % 4) : 5 - ((small - 8) % 5);
  const referral = offers.referral;
  const offerTiles = [
    ...(festiveCoupon ? [{ key: "ny", big: festiveCoupon.kind === "percent" ? `${festiveCoupon.value}% extra` : `₹${festiveCoupon.value} off`, text: `New Year code ${festiveCoupon.code}, above ₹${festiveCoupon.minSubtotal.toLocaleString("en-IN")}`, href: "#ny-offer" }] : []),
    ...(offers.multiBuy.active ? [{ key: "multi", big: `Buy ${offers.multiBuy.minItems}`, text: `Get ${offers.multiBuy.extraPercent}% extra off any ${offers.multiBuy.minItems} pieces`, href: "/offers" }] : []),
    ...(welcome ? [{ key: "welcome", big: welcome.kind === "flat" ? `₹${welcome.value} off` : `${welcome.value}% off`, text: `First order, code ${welcome.code}`, href: "/offers" }] : []),
    ...(referral.active ? [{ key: "refer", big: `₹${referral.referrerReward} each`, text: "Refer a friend, you both save", href: "/refer" }] : []),
  ];
  // the first buttons never lead to a page where nothing can be bought: a side with no open pieces is left out, and
  // while only a few pieces are up, the first button goes straight to them
  const openMen = available.filter((p) => forGender(p, "men")).length;
  const openWomen = available.filter((p) => forGender(p, "women")).length;
  const openModels = oneCardPerGroup(available).length;
  const heroLinks = [
    ...(openModels > 0 && (openMen === 0 || openWomen === 0) ? [{ href: "/shop?sold=0", label: openModels === 1 ? "Shop the piece in stock" : `Shop ${openModels} pieces in stock` }] : []),
    ...(openMen > 0 ? [{ href: "/men", label: "Shop men" }] : []),
    ...(openWomen > 0 ? [{ href: "/women", label: "Shop women" }] : []),
  ];
  if (heroLinks.length === 0) heroLinks.push({ href: "/men", label: "Shop men" }, { href: "/women", label: "Shop women" });
  const heroImg = look("hero");
  const menImg = look("men");
  const womenImg = look("women");
  const qualityImg = look("quality");
  const ld = storeJsonLd();

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />

      <section className="hero-band ny-hero">
        <Confetti className="ny-hero-confetti" />
        <Confetti className="ny-hero-confetti cf-flip" />
        <div className="wrap hero3">
          <div className="hero3-copy">
            {festiveCoupon && (
              <UntilEnd endsAt={festiveCoupon.endsAt}>
                <p className="ny-kicker"><span>New Year drop</span> <strong>&apos;27</strong></p>
              </UntilEnd>
            )}
            <h1>Branded drip. <span className="hero3-stitch">Factory-second prices.</span></h1>
            <p className="hero2-lede">Original brands, best quality, Gen Z fits. One small flaw, shown before you pay.</p>
            {festiveCoupon && (
              <UntilEnd endsAt={festiveCoupon.endsAt}>
                <a href="#ny-offer" className="ny-ticket">
                  <span className="ny-ticket-big">Extra {festiveCoupon.kind === "percent" ? `${festiveCoupon.value}%` : `₹${festiveCoupon.value}`} off</span>
                  <span className="ny-ticket-code">{festiveCoupon.code}</span>
                  <span className="ny-ticket-small">{festiveCoupon.label}</span>
                </a>
              </UntilEnd>
            )}
            <div className="actions">
              {heroLinks.map((l, i) => <Link key={l.href} href={l.href} className={i === 0 ? "btn" : "btn btn-light"}>{l.label}</Link>)}
            </div>
          </div>
          <div className="hero3-visual">
            <span className="ny-year" aria-hidden="true">2027</span>
            {heroImg ? (
              <figure className="hero3-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={heroImg} srcSet={lookSrcSet("hero", 1024)} sizes="(min-width: 920px) 560px, calc(100vw - 40px)" alt={LOOK_ALT.hero} width={1024} height={1024} fetchPriority="high" />
              </figure>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="hero2-art" src="/sample/hero-rack.svg" alt="" width={1550} height={420} />
            )}
            <Link href="/grades" className="hero3-tag" aria-label="How pricing works">
              <span className="hero3-tag-hole" aria-hidden="true" />
              <span className="hero3-tag-title">Honest prices</span>
              <span className="hero3-tag-rows">
                <span className="hero3-tag-row"><span>Returns</span><strong>{site.returns.windowDays} days</strong></span>
                <span className="hero3-tag-row"><span>Delivery</span><strong>Free</strong></span>
                <span className="hero3-tag-row"><span>The flaw</span><strong>Shown first</strong></span>
              </span>
              <span className="hero3-tag-more">How pricing works</span>
            </Link>
          </div>
        </div>
      </section>

      <DropStrip />

      {brands.length > 0 && (
        <nav className="brand-run" aria-label="Shop by brand">
          <ul>
            {brands.map(([slug, b]) => (
              <li key={slug}><Link href={`/shop?brand=${slug}`}>{b.name}</Link></li>
            ))}
          </ul>
          {/* the same names again, only so the moving strip loops without a gap */}
          <ul aria-hidden="true" className="brand-run-copy">
            {brands.map(([slug, b]) => (
              <li key={slug}><Link href={`/shop?brand=${slug}`} tabIndex={-1}>{b.name}</Link></li>
            ))}
          </ul>
        </nav>
      )}

      <section className="wrap band-tight" aria-labelledby="new-h">
        <div className="band-head">
          <h2 id="new-h">Fresh off the rack</h2>
          <Link href={buyable.length > 0 ? "/shop?sold=0" : "/shop"} className="text-link">See all pieces</Link>
        </div>
        <div className="grid">{fresh.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      </section>

      {offerTiles.length > 0 && (
        <section className="ny-offers" aria-labelledby="ny-offers-h">
          <div className="wrap">
            <h2 id="ny-offers-h" className="sr-only">Offers right now</h2>
            <ul className="ny-offer-list">
              {offerTiles.map((o) => (
                <li key={o.key} className={`ny-offer ny-offer-${o.key}`}>
                  <Link href={o.href}>
                    <span className="ny-offer-big">{o.big}</span>
                    <span className="ny-offer-text">{o.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {catTiles.length > 1 && (
        <section className="ny-cats" aria-labelledby="cat-h">
          <Confetti className="ny-cats-confetti" />
          <Confetti className="ny-cats-confetti cf-flip" />
          <div className="wrap">
            <p className="ny-cats-kicker">New Year party edit</p>
            <h2 id="cat-h">Shop the fit</h2>
            <ul className="ny-cat-grid">
              {catTiles.map(({ c, label, p }, i) => (
                <li key={c} className={i === 0 ? "ny-cat ny-cat-big" : "ny-cat"}>
                  <Link href={`/shop?cat=${c}`}>
                    <strong>{label}</strong>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imageUrl(p, p.images[0] ?? "")} alt="" width={300} height={375} loading="lazy" decoding="async" />
                  </Link>
                </li>
              ))}
              <li className="ny-cat ny-cat-all" style={{ ["--all-span" as string]: allSpan }}>
                <Link href="/shop"><strong>See every piece</strong><small>All brands, men and women</small></Link>
              </li>
            </ul>
          </div>
        </section>
      )}

      <ReviewsBand />

      {offers.referral.active && (
        <section className="refer-band" aria-labelledby="refer-h">
          <div className="wrap refer-band-in">
            <div className="refer-band-tags" aria-hidden="true">
              <span className="refer-tag">₹{offers.referral.friendDiscount}<small>for your friend</small></span>
              <span className="refer-plus">+</span>
              <span className="refer-tag refer-tag-you">₹{offers.referral.referrerReward}<small>for you</small></span>
            </div>
            <div className="refer-band-copy">
              <h2 id="refer-h">Refer a friend. You both get ₹{offers.referral.referrerReward}.</h2>
              <p>Your friend gets ₹{offers.referral.friendDiscount} off their first order of ₹{offers.referral.friendMinSubtotal} or more. You get ₹{offers.referral.referrerReward} off your next order once theirs is delivered.</p>
              <Link href="/refer" className="btn">How refer and earn works</Link>
            </div>
          </div>
        </section>
      )}


      <RecentlyViewed />

      {festive && festiveCoupon && (
        <FestiveBand title={festive.title} code={festiveCoupon.code} label={festiveCoupon.label} endsAt={festiveCoupon.endsAt} />
      )}
      {festiveCoupon && (
        <OfferBar code={festiveCoupon.code} minSubtotal={festiveCoupon.minSubtotal} perk={festiveCoupon.kind === "percent" ? `${festiveCoupon.value}% extra off` : `₹${festiveCoupon.value} off`} endsAt={festiveCoupon.endsAt} />
      )}

      <PromiseBand />

      {brands.length > 0 && (
        <section className="brand-band" aria-labelledby="brands-h">
          <div className="wrap">
            <div className="brand-head">
              <h2 id="brands-h">Top brands</h2>
              <p className="brand-big"><strong>Original brands</strong>, delivery free</p>
              <p>Branded quality from labels you already trust.</p>
            </div>
            <ul className="brand-tags brand-wall">
              {brands.map(([slug, b]) => (
                <li key={slug}>
                  <Link href={`/shop?brand=${slug}`}>
                    <span className="tag-hole" aria-hidden="true" />
                    <strong>{b.name}</strong>
                    <small>{b.n > 0 ? `${b.best > 0 ? `Up to ${b.best}% off, ` : ""}${b.n} ${b.n === 1 ? "piece" : "pieces"}` : "Sold out. More in the next drop"}</small>
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/shop" className="brand-all">
                  <strong>See every piece</strong>
                  <small>All brands, men and women</small>
                </Link>
              </li>
            </ul>
          </div>
        </section>
      )}

      {(menImg || womenImg) && (
        <section className="wrap band-tight" aria-label="Shop men or women">
          <div className="gender-banners">
            {([["men", menImg, "Men"], ["women", womenImg, "Women"]] as const).map(([g, img, label]) =>
              img ? (
                <div key={g} className="gender-card">
                  <Link href={`/${g}`} className="gender-banner">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img} srcSet={lookSrcSet(g, 960)} sizes="(min-width: 760px) 50vw, 100vw" alt={LOOK_ALT[g]} width={1024} height={1280} loading="lazy" />
                    <span className="gb-text"><strong>{label}</strong><span>Shop {label.toLowerCase()}</span></span>
                  </Link>
                  <ul className="gb-cats" aria-label={`${label} categories`}>
                    {cats(all, g).map((x) => <li key={x.c}><Link href={`/${g}?cat=${x.c}`}>{x.label}</Link></li>)}
                  </ul>
                </div>
              ) : null,
            )}
          </div>
        </section>
      )}

      {insideOnly.length >= 2 && (
        <section className="wrap band-tight" aria-labelledby="inside-h">
          <div className="band-head">
            <h2 id="inside-h">Flaws nobody sees when you wear it</h2>
            <Link href="/shop?side=inside" className="text-link">See all</Link>
          </div>
          <p className="muted">Inside a seam, a hem or the lining. Outside, it looks new.</p>
          <div className="grid">{fillRow(all.filter((p) => p.defects.every((d) => d.side === "inside")), 4).map((p) => <ProductCard key={p.id} p={p} />)}</div>
        </section>
      )}

      {(offers.multiBuy.active || welcome) && (
        <div className="offer-strip">
          <div className="wrap">
            {offers.multiBuy.active && <p><strong>{offers.multiBuy.label}</strong></p>}
            {welcome && <p>Code <strong>{welcome.code}</strong>: {welcome.label}</p>}
            <Link href="/offers" className="text-link">All offers</Link>
          </div>
        </div>
      )}

      {shopSizes.length > 0 && (
        <section className="wrap band-tight" aria-labelledby="size-shop-h">
          <h2 id="size-shop-h">Shop your size</h2>
          <ul className="budgets shop-sizes">
            {shopSizes.map(({ size, n }) => (
              <li key={size}><Link href={`/shop?size=${encodeURIComponent(size)}`}><span>Size</span> <strong>{size}</strong> <small>{n} {n === 1 ? "piece" : "pieces"}</small></Link></li>
            ))}
          </ul>
        </section>
      )}

      {budgets.length > 0 && (
        <section className="wrap band-tight" aria-labelledby="budget-h">
          <h2 id="budget-h">Shop by budget</h2>
          <ul className="budgets">
            {budgets.map(({ b, n }) => (
              <li key={b}><Link href={`/shop?max=${b}`}><span>Up to</span> <strong>₹{b}</strong> <small>{n} {n === 1 ? "piece" : "pieces"}</small></Link></li>
            ))}
          </ul>
        </section>
      )}

      <section className="quality-band" aria-labelledby="quality-h">
        <div className={`wrap${qualityImg ? " quality-wrap" : ""}`}>
          <div>
            <h2 id="quality-h">Brand quality, checked by hand</h2>
            <p className="lede">Brands can&apos;t sell a piece with a flaw at full price. You get their quality at a factory-second price.</p>
            <ul className="quality">
              {QUALITY.map(([title, text]) => (
                <li key={title}>
                  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" /><path d="m7.5 12.5 3 3 6-6.5" />
                  </svg>
                  <p><strong>{title}</strong> {text}</p>
                </li>
              ))}
            </ul>
            <p><Link href="/grades" className="text-link">How we grade a flaw</Link></p>
          </div>
          {qualityImg && (
            <figure className="quality-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qualityImg} srcSet={lookSrcSet("quality", 1200)} sizes="(min-width: 760px) 50vw, 100vw" alt={LOOK_ALT.quality} width={1024} height={1024} loading="lazy" />
              <span className="quality-tag" aria-hidden="true"><span className="tag-hole" />Checked by hand</span>
            </figure>
          )}
        </div>
      </section>

      <section className="wrap band-tight" aria-labelledby="g-home-h">
        <div className="g-card">
          <div className="g-card-head">
            <ShieldIcon size={40} />
            <h2 id="g-home-h">The {GUARANTEE.name}</h2>
          </div>
          <ul className="g-points-row">
            {GUARANTEE.points.map((x) => (
              <li key={x.h}><h3>{x.h}</h3><p>{x.brief}</p></li>
            ))}
          </ul>
          <p className="small"><Link href="/guarantee" className="text-link">Full terms</Link></p>
        </div>
      </section>

      <section className="wrap band" aria-labelledby="faq-h">
        <h2 id="faq-h">Questions</h2>
        <Faq />
        <p className="small faq-more">
          <Link href="/faq" className="text-link">All questions</Link>
          <span aria-hidden="true"> · </span>
          <Link href="/factory-seconds" className="text-link">What is a factory second?</Link>
        </p>
      </section>

    </>
  );
}
