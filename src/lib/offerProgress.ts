import { offers, type Coupon } from "@/config/offers";
import { quoteCart } from "./cart";
import type { Product } from "./products";

export type OfferProgress = {
  /** what the bag counts toward the code's minimum: pieces after the multi-buy offer */
  value: number;
  target: number;
  /** rupees still to add; 0 once unlocked */
  more: number;
  /** 0 to 1 */
  share: number;
  unlocked: boolean;
};

/**
 * How far a bag is from a coupon's minimum, counted the same way the server counts it
 * (after the multi-buy offer). Null for an empty bag.
 */
export function offerProgress(items: Product[], coupon: Pick<Coupon, "minSubtotal">): OfferProgress | null {
  if (items.length === 0) return null;
  const q = quoteCart(items);
  const value = q.itemsTotal - q.multiBuy;
  const target = coupon.minSubtotal;
  const more = Math.max(0, target - value);
  return { value, target, more, share: Math.min(1, value / target), unlocked: more === 0 };
}

/** One line for the bar, in the buyer's words. */
export function progressLine(p: OfferProgress, code: string, perk: string): string {
  return p.unlocked ? `Unlocked: use ${code} for ${perk}` : `Add ₹${new Intl.NumberFormat("en-IN").format(p.more)} more to get ${perk}`;
}

