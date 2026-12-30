// Questions buyers ask, with short answers that stand on their own. One list feeds the home page,
// the /faq page and its FAQPage markup, so what search engines and AI answers read is exactly what
// a buyer sees. Numbers come from config, so they change when the owner changes a rule.
import { site } from "@/config/site";
import { FIXES } from "@/config/fixes";
import { GRADES, GRADE_ORDER } from "@/lib/pricing";
import { PIECE_HOLD_MINUTES } from "@/lib/support/faq";
import { shippingSentence } from "@/lib/shippingText";

export type FaqItem = { q: string; a: string; group: FaqGroup; home?: boolean };
export type FaqGroup = "pieces" | "price" | "delivery" | "returns";

export const FAQ_GROUPS: { id: FaqGroup; title: string }[] = [
  { id: "pieces", title: "The pieces" },
  { id: "price", title: "Prices and flaws" },
  { id: "delivery", title: "Delivery and payment" },
  { id: "returns", title: "Returns and the guarantee" },
];

const EX = site.shipping.express;
const G = site.guarantee;
const minFix = Math.min(...Object.values(FIXES).map((f) => f.price));
const range = (g: (typeof GRADE_ORDER)[number]) => `${GRADES[g].min}–${GRADES[g].max}%`;
const gradeRanges = `Small flaws are ${range("small")} off, medium ${range("medium")}, large ${range("large")}.`;
const offLow = Math.min(...GRADE_ORDER.map((g) => GRADES[g].min));
const offHigh = Math.max(...GRADE_ORDER.map((g) => GRADES[g].max));

export const FAQ: FaqItem[] = [
  // The pieces
  { group: "pieces", q: "What is Snagzo?", a: "Snagzo is an online store from Bengaluru that sells original brand clothes with one small flaw, for much less than the tag price. Every flaw is shown before you buy." },
  { group: "pieces", home: true, q: "Are these original brand clothes?", a: "Yes. Every listing has a photo of the brand label. No first copies, no thrifted clothes." },
  { group: "pieces", q: "What is a small-flaw piece?", a: "A new piece that a brand's factory set aside because of a small flaw, like a snag, a slipped stitch or a faint mark. It is original and unworn, but cannot go to the brand's shelves at full price." },
  { group: "pieces", q: "Is a small-flaw piece the same as a first copy?", a: "No. A first copy is a fake made to look like a brand. A small-flaw piece is the brand's own piece with a flaw. Snagzo sells no first copies." },
  { group: "pieces", q: "Are the clothes second-hand?", a: "No. They are factory surplus and have never been worn. Snagzo does not sell thrifted or used clothes." },
  { group: "pieces", home: true, q: "Is the quality good?", a: "Yes. The brand's own fabric, stitching and fit, checked by hand. Only one small flaw, shown up close." },
  { group: "pieces", q: "Where do the pieces come from?", a: "From a family stocklot business in Bengaluru that has bought surplus and flawed clothes from companies in bulk for about 20 years." },
  { group: "pieces", q: "Is Snagzo linked to the brands it sells?", a: "No. Snagzo is not affiliated with any brand named on the site. A brand name only says whose piece it is." },
  { group: "pieces", home: true, q: "Will my size be right?", a: "Every listing has flat measurements in cm. Compare them with a piece you own." },
  // Prices and flaws
  { group: "price", home: true, q: "Why so cheap?", a: `Brands can't sell a piece with a flaw at full price. ${gradeRanges}` },
  { group: "price", q: "How do you grade a flaw?", a: "By its size and where it is. Under 1 cm or hard to see is small, 1 to 3 cm or visible when worn is medium, over 3 cm or on the front panel is large." },
  { group: "price", q: "How much do I save on a small-flaw piece?", a: `Every piece shows its price up front. A piece that shows its tag price is ${offLow} to ${offHigh}% off it, set by the flaw, and prices round down so you get at least that much off. A piece sold at one set price shows only that price.` },
  { group: "price", home: true, q: "Inside or outside flaw?", a: "Inside: nobody sees it when you wear it. Outside: it is on the face of the fabric." },
  { group: "price", home: true, q: "Can you fix the flaw for me?", a: `Often, yes, from ₹${minFix}. We fix it before it ships and send you a photo of the fixed piece.` },
  // Delivery and payment
  { group: "delivery", home: true, q: "How fast is delivery?", a: `Within ${EX.minutes} minutes in ${EX.area}, ${site.shipping.karnatakaDays} in the rest of Karnataka. Check your pincode on any piece.` },
  { group: "delivery", q: "Where do you deliver?", a: `${site.shipping.cities}.` },
  { group: "delivery", q: "How much is shipping?", a: shippingSentence() },
  { group: "delivery", home: true, q: "How do I pay?", a: `UPI, card or netbanking. Your piece is held for ${PIECE_HOLD_MINUTES} minutes while you pay.` },
  { group: "delivery", q: "Is cash on delivery available?", a: site.cod ? `Yes, in Karnataka. It costs ₹${site.codFee} extra, shown before you order, and you pay in cash when it arrives. One cash-on-delivery order at a time per phone number. Paying online by UPI has no extra fee.` : "Not yet. You can pay by UPI, card or netbanking." },
  // Returns and the guarantee
  { group: "returns", home: true, q: "Can I return a piece?", a: "Yes, if the size is wrong or a flaw was not shown. The flaw we showed is not a reason to return." },
  { group: "returns", home: true, q: "Is there a guarantee?", a: `Yes, Snagzo's own: original brand, exactly as shown, and a ${G.stitchDays}-day stitch guarantee.` },
  { group: "returns", q: "What if a piece turns out not to be original?", a: `Full refund within ${G.originalDays} days of delivery, and Snagzo pays the return shipping.` },
  { group: "returns", q: "How long does a refund take?", a: `We refund to the way you paid within ${site.returns.refundDays} working days after the piece reaches us.` },
];

/** The ten short questions on the home page. */
export const HOME_FAQ = FAQ.filter((i) => i.home);
