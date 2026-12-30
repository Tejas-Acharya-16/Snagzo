// Structured data (schema.org JSON-LD) and search snippets, built only from real catalogue and config values.
// Checked against claude-seo's merchant-listing rules (scripts/schema_ecommerce_validate.py) and Google's
// return-policy documentation. Rules that matter here:
//  * Sample listings get no Product markup at all: they are not for sale.
//  * itemCondition is DamagedCondition: every piece has a flaw, and we never hide one.
//  * Returns are accepted only for our mistakes (wrong piece, flaw not shown). Google's markup cannot say
//    "no change-of-mind returns", so instead of a "7-day returns" claim the store links to the real policy page.
//  * No review or rating markup: our reviews are about the shop, not about one piece.
import type { Metadata } from "next";
import { site } from "@/config/site";
import { gradeLabel, imageUrl, priceOf, offOf, sizesOf, type Product } from "@/lib/products";
import { inr } from "@/lib/pricing";

const abs = (path: string) => `${site.url}${path}`;

/** The site-wide search snippet (under 155 characters). */
export const SITE_DESCRIPTION =
  "Original brand clothes for men and women from Bengaluru, for much less. Each has one flaw, shown clearly before you buy.";
export const SITE_TITLE = "Snagzo: branded clothes with one small flaw, honest prices";
const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "Snagzo: branded clothes with one honest flaw" };

/**
 * Metadata for one page: its own canonical URL (filters like ?cat= point back to the clean page) and its own
 * share card. Next.js replaces openGraph wholesale, so without this every page would share the home page's card.
 */
export function pageMeta(o: {
  title?: string;
  description: string;
  path: string;
  robots?: Metadata["robots"];
  image?: { url: string; width?: number; height?: number; alt: string };
  type?: "website" | "article";
}): Metadata {
  const shareTitle = o.title ? `${o.title} | ${site.name}` : SITE_TITLE;
  return {
    ...(o.title ? { title: o.title } : {}),
    description: o.description,
    alternates: { canonical: o.path },
    ...(o.robots ? { robots: o.robots } : {}),
    openGraph: {
      title: shareTitle, description: o.description, url: o.path, siteName: site.name, locale: "en_IN",
      type: o.type ?? "website", images: [o.image ?? OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: shareTitle, description: o.description },
  };
}

/** "1 to 3 days" -> { min: 1, max: 3 }; null if the text has no range. */
export function dayRange(text: string): { min: number; max: number } | null {
  const m = /(\d+)\s*(?:to|-|–)\s*(\d+)/.exec(text);
  return m ? { min: Number(m[1]), max: Number(m[2]) } : null;
}

/** Search snippet for a piece, kept under 155 characters so it is not cut off. */
export function productSnippet(p: Product): string {
  const flaw = gradeLabel(p).toLowerCase();
  const was = p.mrp === null ? "" : ` instead of ${inr(p.mrp)} (${offOf(p)}% off)`;
  const full = `${inr(priceOf(p))}${was}. Original ${p.brand}, size ${p.size}, ${flaw}, shown in the photos.`;
  return full.length <= 155 ? full : `${inr(priceOf(p))}${was}. Original ${p.brand}, ${flaw}.`;
}

/** Shipping for one piece to where we deliver today, from site.shipping. Null if the delivery days cannot be read. */
export function shippingDetails(price: number) {
  const ship = site.shipping;
  const days = dayRange(ship.onlyKarnataka ? ship.karnatakaDays : ship.indiaDays);
  if (!days) return null;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: price >= ship.freeAbove ? 0 : ship.flat, currency: "INR" },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN", ...(ship.onlyKarnataka ? { addressRegion: "KA" } : {}) },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      // "We send it out the day you pay"; orders after the evening cut-off leave next morning.
      handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
      // Same day inside Bengaluru, up to the slowest stated range elsewhere.
      transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: days.max, unitCode: "DAY" },
    },
  };
}

/** One real piece as a schema.org Product with its offer. */
function productNode(p: Product) {
  const price = priceOf(p);
  const url = abs(`/p/${p.id}`);
  const shipping = shippingDetails(price);
  return {
    "@type": "Product",
    "@id": `${url}#product`,
    name: `${p.brand} ${p.title}`,
    description: `${p.brand} ${p.title}, size ${p.size}. ${gradeLabel(p)}: ${p.defects.map((d) => d.note).join(" ")}`.slice(0, 5000),
    sku: p.id,
    brand: { "@type": "Brand", name: p.brand },
    image: p.images.map((f) => abs(imageUrl(p, f))),
    size: p.size,
    ...(p.material ? { material: p.material } : {}),
    ...(p.origin ? { countryOfOrigin: p.origin } : {}),
    // the flaw, in words a shopping or AI answer can repeat: grade, size and side of every flaw
    additionalProperty: [
      { "@type": "PropertyValue", name: "Flaw grade", value: gradeLabel(p) },
      ...p.defects.map((d, i) => ({ "@type": "PropertyValue", name: p.defects.length > 1 ? `Flaw ${i + 1}` : "Flaw", value: `${d.side === "inside" ? "Inside" : "Outside"}: ${d.note}` })),
    ],
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "INR",
      price,
      itemCondition: "https://schema.org/DamagedCondition",
      availability: p.status === "available" ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      seller: { "@type": "Organization", name: site.name },
      ...(shipping ? { shippingDetails: shipping } : {}),
    },
  };
}

/**
 * Product + breadcrumb markup for a real piece. Null for samples. A piece sold in several sizes (a group) is
 * marked up as a ProductGroup whose variants are the real sizes, so Google and AI answers see one shirt in
 * five sizes instead of five unrelated shirts.
 */
export function productJsonLd(p: Product) {
  if (p.sample) return null;
  const section = p.fit === "women" ? "women" : "men";
  const url = abs(`/p/${p.id}`);
  const sizes = sizesOf(p).filter((x) => !x.sample);
  const main = sizes.length > 1 && p.group
    ? {
        "@type": "ProductGroup",
        "@id": abs(`/p/${sizes[0]!.id}#group`),
        name: `${p.brand} ${p.title}`,
        productGroupID: p.group,
        brand: { "@type": "Brand", name: p.brand },
        variesBy: "https://schema.org/size",
        hasVariant: sizes.map((x) => ({ ...productNode(x), inProductGroupWithID: p.group })),
      }
    : productNode(p);
  return {
    "@context": "https://schema.org",
    "@graph": [
      main,
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: abs("/") },
          { "@type": "ListItem", position: 2, name: section === "men" ? "Men" : "Women", item: abs(`/${section}`) },
          { "@type": "ListItem", position: 3, name: `${p.brand} ${p.title}`, item: url },
        ],
      },
    ],
  };
}

/** The store and the website, for the home page. Contact details and profiles only once they are filled in. */
export function storeJsonLd() {
  const sameAs = site.instagram ? [`https://www.instagram.com/${site.instagram}`] : [];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "OnlineStore",
        "@id": `${site.url}#store`,
        name: site.name,
        url: site.url,
        // a 512 px square PNG of the stitched-Z icon (Google wants a raster logo of at least 112 px)
        logo: abs("/icons/icon-512.png"),
        image: abs("/og.png"),
        slogan: site.tagline,
        description: SITE_DESCRIPTION,
        // where the shop is and where it delivers today; no street address until the owner publishes one
        address: { "@type": "PostalAddress", addressLocality: "Bengaluru", addressRegion: "Karnataka", addressCountry: "IN" },
        areaServed: site.shipping.onlyKarnataka
          ? [{ "@type": "City", name: "Bengaluru" }, { "@type": "State", name: "Karnataka" }]
          : [{ "@type": "City", name: "Bengaluru" }, { "@type": "Country", name: "India" }],
        knowsAbout: ["Small-flaw branded clothing", "Branded surplus clothing", "Clothing flaw grading"],
        ...(site.legalName ? { legalName: site.legalName } : {}),
        ...(site.email ? { email: site.email } : {}),
        ...(sameAs.length ? { sameAs } : {}),
        hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", merchantReturnLink: abs("/policies/returns") },
      },
      { "@type": "WebSite", "@id": `${site.url}#website`, name: site.name, url: site.url, inLanguage: "en-IN", publisher: { "@id": `${site.url}#store` } },
    ],
  };
}

/** The About page: an AboutPage about the store itself, so answer engines can tie the brand name to this site. */
export function aboutJsonLd() {
  return graphOf({
    "@type": "AboutPage",
    "@id": `${abs("/about")}#page`,
    url: abs("/about"),
    name: `About ${site.name}`,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${site.url}#website` },
    about: { "@id": `${site.url}#store` },
    mainEntity: { "@id": `${site.url}#store` },
  }, storeJsonLd()["@graph"][0]!);
}

/** Breadcrumb trail for an info page: Home, then each step. The last step is the page itself. */
export function breadcrumbJsonLd(trail: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: abs(t.path) })),
  };
}

/** FAQPage markup. Every question and answer must also be shown on the page, word for word. */
export function faqJsonLd(items: { q: string; a: string }[], path: string) {
  return {
    "@type": "FAQPage",
    "@id": `${abs(path)}#faq`,
    url: abs(path),
    inLanguage: "en-IN",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
}

/** A guide written by the shop. Dates are when the text was written and last changed, set by hand. */
export function articleJsonLd(o: { headline: string; description: string; path: string; published: string; modified: string; about?: string }) {
  return {
    "@type": "Article",
    "@id": `${abs(o.path)}#article`,
    headline: o.headline,
    description: o.description,
    url: abs(o.path),
    mainEntityOfPage: abs(o.path),
    inLanguage: "en-IN",
    datePublished: o.published,
    dateModified: o.modified,
    image: abs("/og.png"),
    author: { "@type": "Organization", name: site.name, url: site.url },
    publisher: { "@id": `${site.url}#store` },
    ...(o.about ? { about: { "@type": "Thing", name: o.about } } : {}),
  };
}

/** Wrap several nodes in one graph for a page. */
export const graphOf = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });

/** JSON for a <script type="application/ld+json">, safe to put inside HTML. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
