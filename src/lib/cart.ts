import { offers, findCoupon, REFERRAL_PATTERN } from "@/config/offers";
import { site } from "@/config/site";
import { priceOf, type Product } from "./products";
import { fixFor } from "./fixes";

export type PaymentMethod = "prepaid" | "cod";

/** What the server knows about a code that the browser cannot check on its own. */
export type CodeContext = {
  /** has this phone number paid for an order before? */
  firstOrder?: boolean;
  /** a referral code that exists and is not the buyer's own */
  referralValid?: boolean;
};

export type CartQuote = {
  count: number;
  mrpTotal: number;
  itemsTotal: number;
  tagSaving: number;
  multiBuy: number;
  code: string | null;
  codeDiscount: number;
  codeLabel: string | null;
  codeError: string | null;
  shipping: number;
  codFee: number;
  /** "Fix it before we ship" fees, for pieces the buyer chose and that can be fixed */
  fixTotal: number;
  fixCount: number;
  total: number;
  totalSaving: number;
  /** a nudge such as "Add 1 more piece to get 10% extra off" */
  nudges: string[];
};

const rupees = (n: number) => Math.max(0, Math.floor(n));

export function quoteCart(items: Product[], opts: { code?: string | null; payment?: PaymentMethod; ctx?: CodeContext; fixes?: string[]; now?: Date } = {}): CartQuote {
  const count = items.length;
  // a piece sold at a set price with no tag price counts at its own price, so it adds no "tag saving"
  const mrpTotal = items.reduce((s, p) => s + (p.mrp ?? priceOf(p)), 0);
  const itemsTotal = items.reduce((s, p) => s + priceOf(p), 0);

  const mb = offers.multiBuy;
  const multiBuy = mb.active && count >= mb.minItems ? rupees((itemsTotal * mb.extraPercent) / 100) : 0;
  const afterOffers = itemsTotal - multiBuy;

  let code: string | null = null;
  let codeDiscount = 0;
  let codeLabel: string | null = null;
  let codeError: string | null = null;
  const raw = (opts.code ?? "").trim().toUpperCase();
  if (raw) {
    const coupon = findCoupon(raw, opts.now);
    if (coupon) {
      if (afterOffers < coupon.minSubtotal) codeError = `${coupon.code} needs a cart of ₹${coupon.minSubtotal} or more.`;
      else if (coupon.firstOrderOnly && opts.ctx?.firstOrder === false) codeError = `${coupon.code} is for a first order only.`;
      else {
        code = coupon.code;
        codeLabel = coupon.label;
        codeDiscount = coupon.kind === "flat" ? coupon.value : rupees((afterOffers * coupon.value) / 100);
        if (coupon.maxDiscount) codeDiscount = Math.min(codeDiscount, coupon.maxDiscount);
      }
    } else if (offers.referral.active && REFERRAL_PATTERN.test(raw)) {
      const r = offers.referral;
      if (afterOffers < r.friendMinSubtotal) codeError = `Referral codes need a cart of ₹${r.friendMinSubtotal} or more.`;
      else if (opts.ctx?.firstOrder === false) codeError = "Referral codes are for a first order only.";
      else if (opts.ctx?.referralValid === false) codeError = "That referral code is not valid.";
      else {
        code = raw;
        codeLabel = `Friend's referral: ₹${r.friendDiscount} off`;
        codeDiscount = r.friendDiscount;
      }
    } else {
      codeError = "That code is not valid.";
    }
  }
  // a discount never makes the pieces free
  codeDiscount = Math.min(codeDiscount, Math.max(0, afterOffers - 1));

  const shipping = count === 0 ? 0 : itemsTotal >= site.shipping.freeAbove ? 0 : site.shipping.flat;
  const codFee = count > 0 && opts.payment === "cod" ? site.codFee : 0;
  // fixes are a service, not part of the clothes: offers and codes never apply to them
  const wanted = new Set(opts.fixes ?? []);
  const fixed = items.filter((p) => wanted.has(p.id)).map((p) => fixFor(p)?.price ?? 0).filter((n) => n > 0);
  const fixTotal = fixed.reduce((s, n) => s + n, 0);
  const total = count === 0 ? 0 : afterOffers - codeDiscount + shipping + codFee + fixTotal;

  const nudges: string[] = [];
  if (mb.active && count > 0 && count < mb.minItems) {
    const more = mb.minItems - count;
    nudges.push(`Add ${more} more piece${more > 1 ? "s" : ""} to get ${mb.extraPercent}% extra off.`);
  }
  if (count > 0 && shipping > 0) nudges.push(`Add ₹${site.shipping.freeAbove - itemsTotal} more for free delivery.`);

  return {
    count, mrpTotal, itemsTotal, tagSaving: mrpTotal - itemsTotal, multiBuy, code, codeDiscount, codeLabel, codeError,
    shipping, codFee, fixTotal, fixCount: fixed.length, total, totalSaving: mrpTotal - itemsTotal + multiBuy + codeDiscount, nudges,
  };
}
