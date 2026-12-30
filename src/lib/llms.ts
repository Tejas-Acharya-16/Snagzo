// The text of /llms.txt: a plain summary of the shop for AI assistants and answer engines (llmstxt.org format).
// Built from config at build time, so it says what the site says and nothing more.
import { site } from "@/config/site";
import { GRADES, GRADE_ORDER } from "@/lib/pricing";
import { POLICIES, POLICY_SLUGS } from "@/content/policies";
import { SITE_DESCRIPTION } from "@/lib/seo";

export function llmsText(): string {
  const u = (p: string) => `${site.url}${p}`;
  const ex = site.shipping.express;
  const grades = GRADE_ORDER.map((g) => `- ${GRADES[g].label}: ${GRADES[g].min} to ${GRADES[g].max}% off the tag price. ${GRADES[g].rule}`);
  const status = site.orderingOpen && !site.showSamples
    ? "The shop is open for orders."
    : "The shop is not taking orders yet. Listings on the site today are sample pieces and are not for sale.";
  return [
    `# ${site.name}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `${site.name} is an online store based in Bengaluru, India. It sells new, unworn clothes from known brands that the factory set aside because of a small flaw. Most pieces are one of a kind, and each flaw is photographed, measured and graded before it is listed.`,
    "",
    `Official website: ${site.url}. Other businesses and accounts with similar names, such as snagzo.com, are not connected to this store.${site.instagram ? ` Instagram: https://www.instagram.com/${site.instagram}.` : ""}`,
    "",
    "Key facts:",
    "- Original brand pieces only, with a photo of the brand label on every listing. No first copies, no second-hand or thrifted clothes.",
    `- ${site.name} is not affiliated with any brand it sells. Brand names only say whose piece it is.`,
    ...grades,
    `- Delivery: within ${ex.minutes} minutes in ${ex.area}, ${site.shipping.karnatakaDays} in the rest of Karnataka. ${site.shipping.cities}.`,
    `- Returns: accepted for a wrong size or a flaw that was not shown. The flaw that was shown is not a reason to return.`,
    `- ${site.guarantee.name}: original brand (${site.guarantee.originalDays} days), exactly as shown (${site.guarantee.asShownDays} days), stitches (${site.guarantee.stitchDays} days). Snagzo's own promise, not the brand's warranty.`,
    `- ${status}`,
    "",
    "## Guides",
    "",
    `- [Why one small flaw costs less](${u("/small-flaw")}): what a small-flaw piece is, prices, how it differs from first copies, thrift and export surplus, how to check one is original`,
    `- [Questions and answers](${u("/faq")}): short answers about the pieces, prices, delivery and returns`,
    `- [How flaws are graded](${u("/grades")}): small, medium and large flaws and what each costs`,
    `- [Snagzo Guarantee](${u("/guarantee")}): what Snagzo promises on every piece`,
    `- [About Snagzo](${u("/about")}): where the pieces come from`,
    "",
    "## Policies",
    "",
    ...POLICY_SLUGS.map((s) => `- [${POLICIES[s]!.title}](${u(`/policies/${s}`)}): ${POLICIES[s]!.intro}`),
    "",
    "## Shop",
    "",
    `- [Men](${u("/men")})`,
    `- [Women](${u("/women")})`,
    `- [Offers](${u("/offers")})`,
    "",
  ].join("\n");
}
