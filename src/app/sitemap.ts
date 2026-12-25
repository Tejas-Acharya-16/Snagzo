import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { allProducts } from "@/lib/products";
import { POLICY_SLUGS } from "@/content/policies";

/**
 * Every page that is allowed in search results, and nothing that is not: while sample listings are on show,
 * the shop pages carry noindex, so they stay out of the sitemap too. Real pieces are listed with priority to
 * available ones; sold pieces stay listed (their pages say "sold" and suggest similar pieces).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (p: string) => `${site.url}${p}`;
  const pages = ["", "/factory-seconds", "/faq", "/guarantee", "/grades", "/offers", "/refer", "/about", ...POLICY_SLUGS.map((s) => `/policies/${s}`)];
  const shop = site.showSamples ? [] : ["/men", "/women", "/shop"];
  const products = allProducts(false)
    .filter((p) => !p.sample)
    .map((p) => ({ url: url(`/p/${p.id}`), priority: p.status === "available" ? 0.8 : 0.3 }));
  return [...[...pages, ...shop].map((p) => ({ url: url(p) })), ...products];
}
