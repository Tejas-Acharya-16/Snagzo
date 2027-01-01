import type { Metadata } from "next";
import { ldJson, pageMeta, productJsonLd, productSnippet } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "@/components/ProductGallery";
import { ProductCard } from "@/components/ProductCard";
import { FlawBox } from "@/components/FlawBox";
import { ReserveButton } from "@/components/ReserveButton";
import { StickyBuy } from "@/components/StickyBuy";
import { ReviewsBand } from "@/components/Reviews";
import { BuyerPhotos } from "@/components/BuyerPhotos";
import { BuyHighlights } from "@/components/BuyHighlights";
import { BuyPromise } from "@/components/BuyPromise";
import { ProductRatings, ratingsFor } from "@/components/ProductRatings";
import { reviewStats } from "@/components/Reviews";
import { TrustRow } from "@/components/TrustRow";
import { DeliveryCheck } from "@/components/DeliveryCheck";
import { FewLeft } from "@/components/FewLeft";
import { DELIVERY_SUMMARY } from "@/lib/delivery";
import { GuaranteeBadge } from "@/components/GuaranteeBadge";
import { inr } from "@/lib/pricing";
import { SaveShare } from "@/components/SaveShare";
import { RecentlyViewed, RememberView } from "@/components/RecentlyViewed";
import { OffersBox } from "@/components/OffersBox";
import { CATEGORY_LABEL, allProducts, brandSlug, fillRow, isShownSample, forGender, getProduct, gradeLabel, imageUrl, offOf, priceOf, savingOf, sizesOf, type Gender } from "@/lib/products";
import { site } from "@/config/site";
import { askLink } from "@/lib/whatsapp";
import { freeDelivery, shippingSentence } from "@/lib/shippingText";
import { SizeGuide } from "@/components/SizeGuide";
import { FitStudio } from "@/components/fit/FitStudio";
import { sizeLabel, sizeNumber, sizeNumberNote, sizeSpoken } from "@/lib/sizeNumber";

type Params = { id: string };

export function generateStaticParams(): Params[] {
  return allProducts(site.showSamples).map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const p = getProduct(id);
  if (!p) return { title: "Piece not found" };
  return pageMeta({
    title: `${p.brand} ${p.title}, size ${p.size}`,
    description: productSnippet(p),
    path: `/p/${p.id}`,
    robots: p.sample ? { index: false, follow: false } : undefined,
    image: p.images[0] ? { url: imageUrl(p, p.images[0]), width: 600, height: Math.round(600 * p.aspect), alt: `${p.brand} ${p.title}, size ${p.size}` } : undefined,
  });
}

const LABELS: Record<string, string> = {
  chest: "Chest", bust: "Bust", length: "Length", shoulder: "Shoulder", sleeve: "Sleeve", waist: "Waist", hip: "Hip", rise: "Rise", inseam: "Inseam", thigh: "Thigh", width: "Width",
};

const FOR: Record<string, string> = { men: "Men", women: "Women", unisex: "Men and women" };

export default async function ProductPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const p = getProduct(id);
  if (!p || (p.sample && !site.showSamples)) notFound();

  const section: Gender = p.fit === "women" ? "women" : "men";
  // similar pieces: same section, same category first; only pieces you can buy, so the row never leads to a dead end
  const more = fillRow(allProducts(site.showSamples)
    .filter((q) => q.id !== p.id && (p.group === null || q.group !== p.group) && forGender(q, section) && q.status !== "sold")
    .sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category)), 4);
  const ask = !p.sample && p.status !== "sold" ? askLink(p) : null;

  const ld = productJsonLd(p);
  const guide = <SizeGuide rows={sizesOf(p).map((x) => ({ size: x.size, label: sizeLabel(x.size, x), measurements: x.measurements }))} current={p.size} ask={ask} />;

  return (
    <>
    <div className="wrap page">
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />}
      <nav className="crumb" aria-label="Breadcrumb">
        <Link href={`/${section}`}>{section === "men" ? "Men" : "Women"}</Link>
        <span aria-hidden="true"> / </span>
        <Link href={`/${section}?cat=${p.category}`}>{CATEGORY_LABEL[p.category]}</Link>
      </nav>

      <div className="pdp">
        <ProductGallery p={p} />

        <div className="pdp-info">
          <p className="pdp-brand">
            <Link href={`/shop?brand=${brandSlug(p.brand)}`}>{p.brand}</Link>
            <span className="orig-chip">Original brand</span>
          </p>
          <h1>{p.title}</h1>
          {!isShownSample(p) && <SaveShare id={p.id} title={`${p.brand} ${p.title}`} />}
          {p.sample && <p className="sample-note">Sold out. More in the next drop.</p>}
          {!p.sample && p.note && <p className="piece-note">{p.note}</p>}
          {!p.sample && (() => {
            const r = reviewStats(ratingsFor(p));
            return (
              <p className="rate-line">
                <a href="#pr-h">{r.avg !== null ? <><span className="pr-chip">{r.avg.toFixed(1)} ★</span> {r.rated} {r.rated === 1 ? "rating" : "ratings"}</> : "New, no ratings yet"}</a>
              </p>
            );
          })()}

          <div className="price-block">
            <p className="price-row">
              <span className="price-now">{inr(priceOf(p))}</span>
              {p.mrp !== null && <><s>{inr(p.mrp)}</s>
              <span className="off">{offOf(p)}% off</span></>}
            </p>
            {p.mrp !== null && <>
              <p className="saving">You save {inr(savingOf(p))} on the price printed on the tag.</p>
              {/* From 1 Jan 2027 a shown discount must come with the lowest price of the past 30 days.
                  Snagzo prices are set once and never change, so it is the same price. */}
              <p className="price-low">Lowest price on Snagzo in the last 30 days: {inr(priceOf(p))}</p>
            </>}
            {!isShownSample(p) && <p className="tax-note">Inclusive of all taxes</p>}
          </div>

          {p.group ? (
            <div className="size-row">
              <span className="size-label" id="sizes-h">Size</span>
              <nav className="size-pick" aria-labelledby="sizes-h">
                {sizesOf(p).map((x) =>
                  x.id === p.id ? (
                    <span key={x.id} className="size-chip" aria-current="page" aria-label={`Size ${sizeSpoken(x.size, p)}`}>{sizeLabel(x.size, p)}</span>
                  ) : x.status === "sold" ? (
                    <s key={x.id} className="size-chip size-off" aria-label={`Size ${sizeSpoken(x.size, p)}, sold out`}>{sizeLabel(x.size, p)}</s>
                  ) : (
                    <Link key={x.id} href={`/p/${x.id}`} className="size-chip size-other" aria-label={`Size ${sizeSpoken(x.size, p)}`}>{sizeLabel(x.size, p)}</Link>
                  ),
                )}
              </nav>
              {guide}
            </div>
          ) : (
            <div className="size-row">
              <span className="size-label">Size</span>
              <span className="size-chip" aria-label={`Size ${sizeSpoken(p.size, p)}, the only one`}>{sizeLabel(p.size, p)}</span>
              <span className="muted">Only this one piece.</span>
              {guide}
            </div>
          )}
          {!p.sample && p.status === "available" && <FewLeft id={p.id} size={p.size} />}
          {!isShownSample(p) && p.status !== "sold" && freeDelivery && <p className="free-strip">Free delivery on every order</p>}

          <FlawBox p={p} />

          {Object.keys(p.measurements).length > 0 && (
            <FitStudio pieceId={p.id} defaultShape={p.fit === "women" ? "female" : "male"} photo={imageUrl(p, p.images[0]!)}
              sizeHref={Object.fromEntries(sizesOf(p).map((x) => [x.id, `/p/${x.id}`]))} />
          )}

          <div className="buy">
            <ReserveButton p={p} />
            <BuyPromise p={p} />
            {ask && <a href={ask} className="btn btn-ghost btn-wide" target="_blank" rel="noopener noreferrer">Ask about this piece on WhatsApp</a>}
          </div>
          {p.status !== "sold" && <DeliveryCheck productId={p.id} />}
          {!p.sample && p.status === "available" && <OffersBox />}
          <BuyHighlights p={p} />

          <GuaranteeBadge />

          <TrustRow sample={p.sample} />

          <BuyerPhotos p={p} />
          <ProductRatings p={p} />

          <div className="acc">
            <details open>
              <summary><h2 id="size-h">Size and measurements</h2></summary>
              <p className="muted">Laid flat, in cm and inches. Compare with a piece you own.</p>
              <table className="measure">
                <tbody>
                  <tr><th scope="row">Size on the tag</th><td>{p.size}</td></tr>
                  {sizeNumber(p.size, p) !== null && <tr><th scope="row">Size number</th><td>{sizeNumber(p.size, p)} <span className="muted">({sizeNumberNote(p)})</span></td></tr>}
                  {Object.entries(p.measurements).map(([k, v]) => (
                    <tr key={k}><th scope="row">{LABELS[k] ?? k}</th><td>{v} cm <span className="muted">({(v / 2.54).toFixed(1)} in)</span></td></tr>
                  ))}
                </tbody>
              </table>
            </details>
            <details>
              <summary><h2>Product details</h2></summary>
              <ul className="plain">
                <li>Brand: {p.brand}</li>
                <li>For: {FOR[p.fit]}</li>
                {p.material && <li>Fabric: {p.material}</li>}
                {p.origin && <li>Country of origin: {p.origin}</li>}
                {!p.sample && site.legalName && <li>Sold by: {site.legalName}{site.address ? `, ${site.address}` : ""}. Snagzo is not the brand&apos;s own store.</li>}
                {p.mrp !== null && <li>Price on the tag (MRP): {inr(p.mrp)}</li>}
                <li>Quality: made by {p.brand}, with the brand&apos;s own fabric, stitching and fit. Unworn.</li>
                <li>Checked by hand by Snagzo: seams, stitches, buttons and zips. Sold as photographed, with the flaw shown.</li>
              </ul>
              {p.labelPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="label-photo" src={imageUrl(p, p.labelPhoto)} alt={`Brand label of ${p.brand} ${p.title}`} width={600} height={750} loading="lazy" />
              ) : (
                <p className="muted">Real pieces show the brand label. Samples do not.</p>
              )}
            </details>
            <details>
              <summary><h2>Delivery and returns</h2></summary>
              <ul className="plain">
                <li>Delivery: {DELIVERY_SUMMARY}.</li>
                <li>{shippingSentence()}</li>
                <li>{site.returns.summary}</li>
              </ul>
              <p><Link href="/policies/returns">Full returns policy</Link></p>
            </details>
          </div>
        </div>
      </div>

      {more.length > 0 && (
        <section className="band" aria-labelledby="more-h">
          <div className="band-head">
            <h2 id="more-h">Similar pieces</h2>
            <Link href={`/${section}`} className="text-link">See all</Link>
          </div>
          <div className="grid">{more.map((q) => <ProductCard key={q.id} p={q} />)}</div>
        </section>
      )}

    </div>
    <RecentlyViewed except={p.id} />
    <RememberView id={p.id} />
    <ReviewsBand compact />
    {/* room for the sticky buy bar on phones */}
    <div className="has-buybar" aria-hidden="true" />
    <StickyBuy p={p} />
    </>
  );
}
