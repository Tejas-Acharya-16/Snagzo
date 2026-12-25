import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { dayRange, ldJson, pageMeta, productJsonLd, productSnippet, shippingDetails, SITE_DESCRIPTION, storeJsonLd } from "@/lib/seo";
import { allProducts, getProduct, priceOf, type Product } from "@/lib/products";
import { site } from "@/config/site";
import sitemap from "@/app/sitemap";
import robots, { AI_SEARCH_BOTS } from "@/app/robots";
import { breadcrumbJsonLd, faqJsonLd, articleJsonLd } from "@/lib/seo";
import { FAQ, HOME_FAQ, FAQ_GROUPS } from "@/content/faq";
import { llmsText } from "@/lib/llms";

// A real (non-sample) piece built from a sample, since the catalogue has only samples until real stock is listed.
const sample = getProduct("smp-overshirt-olive")!;
const real: Product = { ...sample, id: "real-overshirt-1", sample: false, status: "available" };

type Node = Record<string, unknown>;
const graph = (ld: unknown) => (ld as { "@graph": Node[] })["@graph"];

describe("product structured data", () => {
  it("is never added to a sample listing", () => {
    expect(productJsonLd(sample)).toBeNull();
  });

  it("has what Google needs for a merchant listing, from real catalogue values", () => {
    const [product, crumbs] = graph(productJsonLd(real));
    const offer = product!.offers as Node;
    expect(product).toMatchObject({ "@type": "Product", name: `${real.brand} ${real.title}`, sku: real.id, brand: { name: real.brand } });
    expect((product!.image as string[])[0]).toMatch(/^https:\/\/snagzo\.in\//);
    expect(product!.description).toContain(real.defects[0]!.note);
    expect(offer).toMatchObject({ "@type": "Offer", priceCurrency: "INR", price: priceOf(real), availability: "https://schema.org/InStock" });
    expect(offer.itemCondition).toBe("https://schema.org/DamagedCondition"); // every piece has a flaw
    expect(crumbs).toMatchObject({ "@type": "BreadcrumbList" });
    expect((crumbs!.itemListElement as Node[]).map((i) => i.position)).toEqual([1, 2, 3]);
  });

  it("marks sold pieces as sold out", () => {
    const offer = graph(productJsonLd({ ...real, status: "sold" }))[0]!.offers as Node;
    expect(offer.availability).toBe("https://schema.org/SoldOut");
  });

  it("carries no review or rating markup: our reviews are about the shop, not one piece", () => {
    expect(JSON.stringify(productJsonLd(real))).not.toMatch(/aggregateRating|"review"/);
  });

  it("states shipping from the shop's settings: free above the threshold, Karnataka only for now", () => {
    expect(dayRange("1 to 3 days")).toEqual({ min: 1, max: 3 });
    expect(dayRange("soon")).toBeNull();
    const cheap = shippingDetails(site.shipping.freeAbove - 1)!;
    const free = shippingDetails(site.shipping.freeAbove)!;
    expect((cheap.shippingRate as Node).value).toBe(site.shipping.flat);
    expect((free.shippingRate as Node).value).toBe(0);
    expect(cheap.shippingDestination).toMatchObject({ addressCountry: "IN", ...(site.shipping.onlyKarnataka ? { addressRegion: "KA" } : {}) });
    expect((cheap.deliveryTime as { transitTime: Node }).transitTime).toMatchObject({ minValue: 0, maxValue: dayRange(site.shipping.karnatakaDays)!.max, unitCode: "DAY" });
  });

  it("is safe inside a script tag", () => {
    expect(ldJson({ name: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });

  it("writes the real-piece markup for claude-seo's validator (see docs/SEO.md)", () => {
    mkdirSync("test-results", { recursive: true }); // absent on a fresh checkout (CI)
    writeFileSync("test-results/product-ld.json", JSON.stringify(productJsonLd(real), null, 2));
  });
});

describe("store structured data", () => {
  it("links to the real returns page instead of claiming a return window Google would show as change-of-mind returns", () => {
    const [store, website] = graph(storeJsonLd());
    expect(store).toMatchObject({ "@type": "OnlineStore", name: "Snagzo", hasMerchantReturnPolicy: { merchantReturnLink: "https://snagzo.in/policies/returns" } });
    expect(JSON.stringify(store!.hasMerchantReturnPolicy)).not.toMatch(/merchantReturnDays|FreeReturn/);
    expect(website).toMatchObject({ "@type": "WebSite" });
  });
  it("adds email and Instagram only once they are filled in", () => {
    const json = JSON.stringify(storeJsonLd());
    expect(json.includes('"email"')).toBe(Boolean(site.email));
    expect(json.includes("instagram.com")).toBe(Boolean(site.instagram));
  });
});

describe("search snippets and canonical URLs", () => {
  it("keeps every snippet under 155 characters", () => {
    expect(SITE_DESCRIPTION.length).toBeLessThanOrEqual(155);
    for (const p of allProducts(true)) expect(productSnippet(p).length, p.id).toBeLessThanOrEqual(155);
  });
  it("gives each page its own canonical URL and share card", () => {
    const m = pageMeta({ title: "Men's branded clothes", description: "d", path: "/men" });
    expect(m.alternates?.canonical).toBe("/men");
    expect(m.openGraph).toMatchObject({ url: "/men", title: "Men's branded clothes | Snagzo" });
  });
});

describe("sitemap and robots", () => {
  const urls = sitemap().map((e) => e.url);
  it("lists only pages that may appear in search", () => {
    expect(urls.some((u) => u.includes("/p/smp-"))).toBe(false);
    expect(urls).toContain("https://snagzo.in/guarantee");
    if (site.showSamples) expect(urls.some((u) => /\/(men|women|shop)$/.test(u))).toBe(false);
  });
  it("keeps API routes out of crawling and points to the sitemap", () => {
    const r = robots();
    const rule = Array.isArray(r.rules) ? r.rules[0]! : r.rules;
    expect(rule.disallow).toContain("/api/");
    expect(r.sitemap).toBe("https://snagzo.in/sitemap.xml");
  });
});

describe("answer engines and AI search", () => {
  it("names the AI search crawlers in robots.txt and lets them in", () => {
    const rules = robots().rules;
    const list = Array.isArray(rules) ? rules : [rules];
    const ai = list.find((r) => Array.isArray(r.userAgent) && r.userAgent.includes("OAI-SearchBot"))!;
    for (const bot of AI_SEARCH_BOTS) expect(ai.userAgent).toContain(bot);
    expect(ai.allow).toBe("/");
    expect(ai.disallow).toContain("/api/");
  });

  it("lists the guide and the FAQ in the sitemap", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain(`${site.url}/factory-seconds`);
    expect(urls).toContain(`${site.url}/faq`);
  });

  it("marks up every FAQ question with the same words the page shows", () => {
    const ld = faqJsonLd(FAQ, "/faq") as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    expect(ld.mainEntity).toHaveLength(FAQ.length);
    ld.mainEntity.forEach((q, i) => {
      expect(q.name).toBe(FAQ[i]!.q);
      expect(q.acceptedAnswer.text).toBe(FAQ[i]!.a);
    });
  });

  it("keeps FAQ answers short enough to be quoted whole, and every question in a group", () => {
    const groups = new Set(FAQ_GROUPS.map((g) => g.id));
    for (const i of FAQ) {
      expect(i.a.length, i.q).toBeLessThanOrEqual(240);
      expect(i.q.endsWith("?"), i.q).toBe(true);
      expect(groups.has(i.group)).toBe(true);
    }
    expect(new Set(FAQ.map((i) => i.q)).size).toBe(FAQ.length);
    expect(HOME_FAQ).toHaveLength(10);
  });

  it("never claims what the shop cannot back up: no ratings, no brand ties", () => {
    const all = JSON.stringify([faqJsonLd(FAQ, "/faq"), storeJsonLd(), llmsText()]);
    expect(all).not.toMatch(/aggregateRating|ratingValue|reviewCount/);
    expect(all).not.toMatch(/authori[sz]ed (dealer|seller|retailer)|official (store|partner)/i);
  });

  it("builds breadcrumbs from the home page down, with absolute URLs", () => {
    const b = breadcrumbJsonLd([{ name: "Questions", path: "/faq" }]) as { itemListElement: { position: number; item: string; name: string }[] };
    expect(b.itemListElement.map((i) => i.position)).toEqual([1, 2]);
    expect(b.itemListElement[0]).toMatchObject({ name: "Home", item: `${site.url}/` });
    expect(b.itemListElement[1]!.item).toBe(`${site.url}/faq`);
  });

  it("dates the guide and names Snagzo as its author", () => {
    const a = articleJsonLd({ headline: "h", description: "d", path: "/factory-seconds", published: "2026-12-25", modified: "2026-12-25" });
    expect(a).toMatchObject({ "@type": "Article", datePublished: "2026-12-25", author: { "@type": "Organization", name: site.name } });
  });

  it("puts the shop in Bengaluru without inventing a street address", () => {
    const store = graph(storeJsonLd())[0]!;
    expect(store.address).toMatchObject({ addressLocality: "Bengaluru", addressCountry: "IN" });
    expect(JSON.stringify(store.address)).not.toMatch(/streetAddress|postalCode/);
  });

  it("describes each real piece's flaw as product properties", () => {
    const props = graph(productJsonLd(real))[0]!.additionalProperty as { name: string; value: string }[];
    expect(props[0]!.name).toBe("Flaw grade");
    expect(props.length).toBe(1 + real.defects.length);
    expect(props[1]!.value).toContain(real.defects[0]!.note);
  });

  it("writes llms.txt from config: honest about samples, links on this site only", () => {
    const t = llmsText();
    expect(t.startsWith(`# ${site.name}\n`)).toBe(true);
    expect(t).toContain(`${site.url}/factory-seconds`);
    if (site.showSamples || !site.orderingOpen) expect(t).toContain("not taking orders yet");
    const links = [...t.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1]!);
    expect(links.length).toBeGreaterThan(5);
    for (const l of links) expect(l.startsWith(site.url), l).toBe(true);
  });
});
