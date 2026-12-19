# SEO

Audited on 20 Dec 2026 against [claude-seo](https://github.com/AgriciDaniel/claude-seo) (MIT): its 49 on-page
checks (`page_checks.py`) on the production build, and its merchant-listing validator
(`schema_ecommerce_validate.py`) on a real piece's markup (`tests/seo.test.ts` writes it to
`test-results/product-ld.json`).

## What the site does

- **Every page has its own canonical URL and share card.** Filter links like `/men?cat=jeans` point back to `/men`. Before this, every page shared the home page's card.
- **Product markup for real pieces only:** Product + Offer (price in INR, in stock or sold out, condition `DamagedCondition` because every piece has a flaw), shipping cost and delivery time from `site.shipping`, and a breadcrumb trail. Sample listings get none: they are not for sale.
- **Store markup on the home page:** OnlineStore + WebSite. The return policy is a link to `/policies/returns`. Google's markup cannot say "returns only for our mistakes", and a "7-day returns" badge would read as change-of-mind returns.
- **No review or rating markup.** Our reviews are about the shop, not about one piece.
- **Sitemap lists only pages allowed in search.** While samples are on show, the shop pages carry noindex and stay out of the sitemap. When `showSamples` goes off, Men, Women, Shop and every real piece join it on their own.
- **robots.txt** lets every crawler in, AI search crawlers included (OAI-SearchBot, Claude-SearchBot, PerplexityBot), and keeps `/api/` out.
- **Snippets stay under 155 characters.** Titles name what the page sells.
- **The first two product photos on shop pages load at once** (they are the largest image on the page).

Validator result for a real piece: no critical or high findings. Three medium notes are deliberate: the return policy is at store level, which Google recommends; there is no loyalty program; and pieces are one of a kind, so there are no size or colour variants (no ProductGroup).

## At launch (free, the owner does these)

1. **Google Search Console:** add `snagzo.in` as a domain property (Cloudflare adds the DNS record), then submit `https://snagzo.in/sitemap.xml`.
2. **Bing Webmaster Tools:** import the site from Search Console (Bing also feeds ChatGPT search).
3. Open one real product page in Google's **Rich Results Test** and check that Product and Breadcrumb are found.
4. Optional: **Google Merchant Center free listings**, so pieces can show in Google's Shopping tab at no cost. Set the same shipping and returns there as on the site.
5. `npm run check` keeps the rules above in place (`tests/seo.test.ts`).
