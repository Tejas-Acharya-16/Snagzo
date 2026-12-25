import { site } from "../src/config/site";
import { allProducts } from "../src/lib/products";

// Run with: npm run launch-check. Lists what must be set before real orders open.
const missing: string[] = [];
const need = (ok: unknown, what: string) => { if (!ok) missing.push(what); };

need(site.whatsapp, "site.whatsapp: WhatsApp number for questions and drop alerts");
need(site.legalName, "site.legalName: seller's legal name (required on the site for e-commerce)");
need(site.address, "site.address: principal address");
need(site.grievanceOfficer, "site.grievanceOfficer: name, role, phone, email (must be shown; complaints acknowledged in 48 hours)");
need(site.grievanceOfficer?.phone, "site.grievanceOfficer.phone: a phone or WhatsApp number for complaints");
need(site.policiesReviewed, "site.policiesReviewed: set true after you read, fix and (ideally) get the policy pages reviewed");
need(site.email, "site.email: public email");
need(site.instagram, "site.instagram: handle");
need(!site.showSamples || allProducts(false).length > 0, "no real products yet");
need(allProducts(false).length >= 8, "fewer than 8 real pieces: a first drop under 8 pieces looks empty");
if (site.orderingOpen && allProducts(false).length === 0) missing.push("orderingOpen is true but there are no real products");
if (site.orderingOpen && allProducts().some((p) => p.sample)) missing.push("orderingOpen is true while sample products are still in products.json");


console.log("Also needed on Cloudflare (Workers > snagzo > Settings > Variables and secrets), not in this repo:");
console.log("  RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY");
console.log("  ANTHROPIC_API_KEY (support chat; set a monthly spend limit first)");
console.log("  PII_KEY and PII_HASH_KEY (customer details encrypted; keep copies in your password manager)");
console.log("  the queues snagzo-order-events and snagzo-order-events-dlq (npx wrangler queues create ...)");
console.log("  and the database set up from supabase/migrations/001 to 006, in number order. See 'Deploy your own copy' in README.md.\n");
if (missing.length) {
  console.log("NOT READY. Still to do:");
  for (const m of missing) console.log("  - " + m);
  process.exit(1);
}
console.log("Ready: all launch settings are filled.");
