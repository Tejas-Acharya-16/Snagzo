import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/**
 * Everyone may crawl the shop, including AI search crawlers (OAI-SearchBot, Claude-SearchBot, PerplexityBot)
 * so the shop can be cited in AI answers. API routes are not pages. Bag, checkout and order pages stay
 * crawlable so search engines can read their noindex tag.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/bag"] }, sitemap: `${site.url}/sitemap.xml` };
}
