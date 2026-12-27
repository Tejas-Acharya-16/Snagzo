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
- **Banners have an 800 px copy for phones** (`public/look/<name>-800.webp`, made by `npm run looks`). On a typical phone (390 px wide, 2x screen) the hero drops from 178 KB to 91 KB; 3x screens still get the full file.

## Answer engines and AI search (AEO, GEO), added 25 Dec 2026

- **`/faq`**: 22 questions in four groups, with FAQPage markup built from the same list (`src/content/faq.ts`), so the markup always matches what a buyer sees. The home page shows ten of them. Google only shows FAQ rich results for a few government and health sites, so this is for Bing, ChatGPT, Perplexity and Gemini, which read and quote it.
- **`/small-flaw`** (was `/factory-seconds`, redirected; owner dropped the term 27 Dec 2026): a guide that answers "why does one small flaw cost less?" in its first two sentences, then one question per heading (why so cheap, first copy vs thrift vs export surplus, kinds of flaws, how to check a piece is original, returns, Bengaluru). Article markup with a hand-set date: change `MODIFIED` when the text changes.
- **`/llms.txt`**: a plain summary for AI assistants, built from `site.ts`. It says plainly when the shop is not taking orders yet.
- **robots.txt names AI crawlers** (search: OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User; training: GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot) and lets them in. To stop AI training but keep AI search citations, remove `AI_TRAINING_BOTS` in `src/app/robots.ts`.
- **Store markup says where the shop is**: Bengaluru, Karnataka, India, and that it delivers in Bengaluru and Karnataka. No street address until the owner publishes one.
- **Each real piece's flaws are product properties** (grade, side, note), so a shopping or AI answer can repeat the flaw instead of hiding it.
- **Breadcrumb markup** on the guide, FAQ, grades, guarantee, about and policy pages. Footer links to the FAQ and the guide, and the home FAQ links to both.

All markup type-checks against schema.org (schema-dts). `tests/seo.test.ts` keeps it honest: no rating markup, no brand-partner words, FAQ markup equal to the page text.

Validator result for a real piece: no critical or high findings. Three medium notes are deliberate: the return policy is at store level, which Google recommends; there is no loyalty program; and pieces are one of a kind, so there are no size or colour variants (no ProductGroup).

## Off the site (free, the owner does these)

The site address must be right first: `site.url` in `src/config/site.ts` decides every canonical link, the sitemap and llms.txt (PR #25 sets the free workers.dev address). Every step below that names a domain is simpler with a custom domain; the ones marked *domain* need one.

1. **Google Search Console:** with a custom domain, add it as a domain property (Cloudflare adds the DNS record). On the free workers.dev address, use a URL-prefix property with the HTML-tag method (send the tag; it goes in `layout.tsx`). Then submit `/sitemap.xml`.
2. **Bing Webmaster Tools:** import the site from Search Console (Bing also feeds ChatGPT search).
3. Open one real product page in Google's **Rich Results Test** and check that Product and Breadcrumb are found.
4. **Google Merchant Center free listings** (*domain*, and real pieces first), so pieces can show in Google's Shopping tab at no cost. Set the same shipping and returns there as on the site.
5. **Cloudflare AI crawler settings** (*domain*): when the domain is added, check Security > Settings > AI Crawler and Agent access policies stays on Allow, so Cloudflare does not block the crawlers robots.txt lets in.
6. **Google Business Profile:** online-only shops are not eligible (Google's eligibility guidelines). Only if customers can visit a staffed spot during set hours, for example a pickup counter.
7. **Mentions that AI answers draw on:** Instagram bio link, honest answers on Reddit and Quora where people ask about branded seconds in Bengaluru, YouTube Shorts and reels that say "factory seconds", a Startup India profile, college and E-Cell pages. Never paid or made-up reviews.
8. `npm run check` keeps the rules above in place (`tests/seo.test.ts`).
