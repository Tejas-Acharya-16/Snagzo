import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/**
 * AI crawlers named on purpose, so a later "block all bots" change has to remove them by name.
 * Search and answer crawlers fetch pages to cite them in ChatGPT, Claude, Perplexity and Google answers.
 * Training crawlers (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot) teach models what Snagzo is;
 * the owner can drop them here without losing AI search citations.
 */
export const AI_SEARCH_BOTS = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User"];
export const AI_TRAINING_BOTS = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot"];

/**
 * Everyone may crawl the shop. API routes are not pages. Checkout and order pages stay crawlable so search
 * engines can read their noindex tag.
 */
export default function robots(): MetadataRoute.Robots {
  const disallow = ["/api/", "/bag", "/admin"];
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      { userAgent: [...AI_SEARCH_BOTS, ...AI_TRAINING_BOTS], allow: "/", disallow },
    ],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
