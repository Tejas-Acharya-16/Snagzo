import { site } from "@/config/site";
import { offers, liveCoupons } from "@/config/offers";
import { GRADES, GRADE_ORDER, inr, rangeText } from "@/lib/pricing";
import { freeDelivery, shippingSentence } from "@/lib/shippingText";
import { allProducts, priceOf, sizesOf } from "@/lib/products";

/**
 * Fixed answers for the quick-reply buttons and for when the AI model is not available.
 * Every number is read from the site config, so these answers cannot drift from the policy pages.
 * Pure functions with no server-only imports: the browser also uses them (preview build, quick replies).
 */

export type Intent =
  | "track" | "cancel" | "returns" | "shipping" | "payments" | "flaws"
  | "sizing" | "original" | "offers" | "reserve" | "contact" | "human" | "pieces";

export type Answer = { reply: string; handoff: boolean; action?: "track" };

/** Pieces are held this long while the buyer pays. Must equal HOLD_MINUTES in src/lib/server/orders.ts (a test checks). */
export const PIECE_HOLD_MINUTES = 15;

export const CHIPS: { intent: Intent; label: string }[] = [
  { intent: "pieces", label: "What is on sale" },
  { intent: "track", label: "Track my order" },
  { intent: "returns", label: "Returns and refunds" },
  { intent: "shipping", label: "Shipping and delivery" },
  { intent: "payments", label: "Payments" },
  { intent: "flaws", label: "About the flaws" },
  { intent: "human", label: "Talk to a person" },
];

const KEYWORDS: Record<Intent, RegExp> = {
  track: /\b(track|tracking|where is my|status|dispatch(ed)?|not (yet )?(arrived|received|delivered)|my order)\b/i,
  cancel: /\bcancel/i,
  returns: /\b(return|refund|exchange|replace(ment)?|money back|wrong (size|piece|item)|damaged parcel)\b/i,
  shipping: /\b(ship(ping)?|deliver(y|ed)?|courier|pincode|pin code|express|how long|how many days|free delivery|120)\b/i,
  payments: /\b(pay(ment|ments)?|upi|card|cod|cash on delivery|razorpay|netbanking|net banking|wallet|gpay|phonepe|paytm|payment failed|invoice|gst bill)\b/i,
  flaws: /\b(flaws?|defects?|damage[ds]?|stains?|holes?|tears?|snags?|grades?|small flaw|medium flaw|large flaw|imperfect)\b/i,
  sizing: /\b(size|sizes|sizing|measure(ments?)?|fit|chest|waist|length|shoulder|inch(es)?|cm)\b/i,
  original: /\b(original|genuine|fake|first copy|authentic|real brand|guarantee|warranty|affiliat\w*|brand(ed)? tag|label)\b/i,
  offers: /\b(coupon|offers?|discount code|promo|referral|refer|buy 3|bank offer|code)\b/i,
  reserve: /\b(hold|reserve|reserved|15 minutes|one of a kind|sold out|available|availability|stock|restock|drop)\b/i,
  contact: /\b(whatsapp|email|e-mail|call|phone number|contact|address|gstin|grievance|instagram)\b/i,
  human: /\b(human|agent|a person|real person|talk to (someone|a)|support (executive|team)|complaint|escalate|manager)\b/i,
  pieces: /\b(price|prices|cost|costs|how much|rate|on sale|what do you sell|what.{0,10}(sell|available)|shirts?|overshirts?|flannel|hoalen|new arrivals?|collection|catalogue|products?)\b/i,
};

/** Order matters: the first intent with a keyword hit wins, so specific needs come before general topics. */
const ORDER: Intent[] = ["cancel", "human", "track", "returns", "payments", "shipping", "flaws", "pieces", "sizing", "original", "offers", "reserve", "contact"];

export function matchIntent(text: string): Intent | null {
  for (const i of ORDER) if (KEYWORDS[i].test(text)) return i;
  return null;
}

function contactLine(): string {
  const parts: string[] = [];
  if (site.whatsapp) parts.push("WhatsApp");
  if (site.email) parts.push(`email (${site.email})`);
  return parts.length ? `You can reach us on ${parts.join(" or ")}.` : "Our WhatsApp and email are not set up yet; they will be on the Contact page when the shop opens.";
}

function offerLines(): string[] {
  const lines: string[] = [];
  if (offers.multiBuy.active) lines.push(offers.multiBuy.label);
  for (const c of liveCoupons()) lines.push(`${c.code}: ${c.label}`);
  if (offers.referral.active) lines.push(`Refer a friend: they get ${inr(offers.referral.friendDiscount)} off, and you earn ${inr(offers.referral.referrerReward)} once their order is delivered.`);
  for (const b of offers.bank) lines.push(`${b.bank}: ${b.label}`);
  return lines;
}

export function faqAnswer(intent: Intent): Answer {
  const s = site;
  switch (intent) {
    case "track":
      return { reply: "Enter your order number and the phone number you used. I will show you where your order stands.", handoff: false, action: "track" };
    case "cancel":
      return {
        reply: `I cannot cancel an order from this chat. Write to us with your order number as soon as you can. ${contactLine()} The sooner you write, the easier it is to stop it.`,
        handoff: true,
      };
    case "returns":
      return {
        reply: `${s.returns.summary} Write to us within ${s.returns.windowDays} days of delivery with your order number and photos. We refund the way you paid within ${s.returns.refundDays} working days after the piece reaches us and we check it. The full rules are on the Returns and refunds page.`,
        handoff: false,
      };
    case "shipping": {
      const x = s.shipping.express;
      const where = s.shipping.onlyKarnataka ? "We deliver in Karnataka for now" : s.shipping.cities;
      return {
        reply: `${where}. ${shippingSentence()} Bengaluru (pincodes starting ${x.pincodePrefixes.join(", ")}): within ${x.minutes} minutes of payment for orders paid between ${x.hours}. Rest of Karnataka: ${s.shipping.karnatakaDays}.`,
        handoff: false,
      };
    }
    case "payments":
      return {
        reply: `${s.payment}. ${s.cod ? `Cash on delivery adds ${inr(s.codFee)}.` : "Cash on delivery is not available yet."} While you pay, the pieces in your bag are held for you for ${PIECE_HOLD_MINUTES} minutes. The full amount is shown before you pay. If a payment fails, the pieces are released and you can try again.`,
        handoff: false,
      };
    case "flaws": {
      const rows = GRADE_ORDER.map((g) => `${GRADES[g].label} (${rangeText(g)}): ${GRADES[g].rule}`);
      return {
        reply: `Every piece has one flaw, shown in the photos with its size. ${rows.join(" ")} The flaw we photographed is what the discount pays for, so it is not a reason to return.`,
        handoff: false,
      };
    }
    case "sizing":
      return {
        reply: "Every piece page has a Size guide with flat measurements in cm. Lay a garment you already wear flat and compare. Some styles come in several sizes, picked on the piece page; others are a single piece in one size. If we send the wrong size or piece, you can return it for a refund.",
        handoff: false,
      };
    case "original":
      return {
        reply: `We sell original brand pieces only, each with a photo of its label. The ${s.guarantee.name} is ours, not the brand's: not original, full refund and we pay return shipping (${s.guarantee.originalDays} days); not as shown, full refund (${s.guarantee.asShownDays} days); a seam or stitch opens with normal wear, free repair or refund (${s.guarantee.stitchDays} days). Snagzo is not connected to any brand, and the brand's own warranty does not apply.`,
        handoff: false,
      };
    case "offers": {
      const lines = offerLines();
      return {
        reply: lines.length ? `Offers right now: ${lines.join(" ")} One code per order.` : "There are no extra offers right now. The prices on the pieces already have the flaw discount in them.",
        handoff: false,
      };
    }
    case "reserve":
      return {
        reply: s.orderingOpen
          ? `Some pieces are one of a kind, and some styles have several in each size. Adding one to your bag does not hold it. When you start paying, the pieces are held for you for ${PIECE_HOLD_MINUTES} minutes. When a piece or size is gone, it shows as sold out.`
          : "The shop is not open for orders yet. When we open, pieces go to whoever pays first. Join the drop alert to hear first.",
        handoff: false,
      };
    case "contact":
      return { reply: `${contactLine()} ${s.legalName ? "" : "Our business details will be on the site before we start selling."}`.trim(), handoff: true };
    case "pieces": {
      const seen = new Set<string>();
      const lines: string[] = [];
      for (const p of allProducts(false)) {
        if (p.sample || p.status !== "available" || seen.has(p.group ?? p.id)) continue;
        seen.add(p.group ?? p.id);
        const open = sizesOf(p).filter((x) => x.status === "available").map((x) => x.size);
        lines.push(`${p.brand} ${p.title}: ${open.length > 1 ? `sizes ${open.join(", ")}` : `size ${p.size}`}, ${inr(priceOf(p))}.`);
      }
      return {
        reply: lines.length
          ? `On sale now: ${lines.join(" ")}${freeDelivery ? " Delivery is free." : ""} The price shown on the piece is the price you pay, flaw shown in the photos.`
          : "Nothing is on sale right now. The next drop is coming; join the drop alert to hear first.",
        handoff: false,
      };
    }
    case "human":
      return { reply: `I am an AI assistant, and I can pass you to a person. ${contactLine()} Please include your order number if you have one.`, handoff: true };
  }
}

export const DEFAULT_ANSWER: Answer = {
  reply: "I am not sure about that one, and I do not want to guess. Use one of the buttons, or ask us directly and a person will answer.",
  handoff: true,
};
