/**
 * Snagzo's own offers. Every number here is a DRAFT for the owner to approve:
 * the pieces are already 70 to 90% off, so each extra offer comes out of a thin margin.
 * The server recomputes all of this; nothing the browser sends can change a discount.
 */

export type Coupon = {
  code: string;
  kind: "flat" | "percent";
  /** rupees for flat, percent for percent */
  value: number;
  /** cap for percent coupons, in rupees */
  maxDiscount?: number;
  /** cart value needed, after the multi-buy offer */
  minSubtotal: number;
  /** checked on the server against paid orders for the same phone number */
  firstOrderOnly: boolean;
  /** shown to buyers */
  label: string;
  active: boolean;
  /** optional window, ISO with the India offset; the server refuses the code outside it */
  startsAt?: string;
  endsAt?: string;
};

export type BankOffer = {
  bank: string;
  label: string;
  /** set up with Razorpay Offers (or the bank); the discount is applied on the payment page */
  terms: string;
};

export const offers = {
  multiBuy: {
    active: true,
    minItems: 3,
    extraPercent: 10,
    label: "Buy any 3, get 10% extra off",
  },
  coupons: [
    { code: "WELCOME100", kind: "flat", value: 100, minSubtotal: 999, firstOrderOnly: true, label: "₹100 off your first order above ₹999", active: true },
    { code: "SNAG5", kind: "percent", value: 5, maxDiscount: 150, minSubtotal: 1499, firstOrderOnly: false, label: "5% off above ₹1,499, up to ₹150", active: true },
    // DRAFT: New Year offer, shown in the band at the top of the home page until it ends
    { code: "NEWYEAR27", kind: "percent", value: 10, maxDiscount: 300, minSubtotal: 1499, firstOrderOnly: false, label: "Extra 10% off above ₹1,499, up to ₹300. Till 5 Jan", active: true, endsAt: "2027-01-05T23:59:59+05:30" },
  ] satisfies Coupon[] as Coupon[],
  referral: {
    active: true,
    /** a friend using your code */
    friendDiscount: 150, // owner, 25 Dec 2026: ₹150 (was ₹100)
    friendMinSubtotal: 799,
    /** what the person who shared the code earns once the friend's order is delivered */
    referrerReward: 150, // owner, 25 Dec 2026: ₹150 (was ₹100)
  },
  /**
   * Leave empty until a real offer is set up. Showing a bank offer that does not exist is
   * misleading advertising. Example once live:
   * { bank: "HDFC Bank", label: "10% off up to ₹100 on HDFC credit cards", terms: "Min ₹999. Applied on the payment page." }
   */
  bank: [] as BankOffer[],
  /** one code per order (coupon or referral); the multi-buy offer stacks with it */
  oneCodePerOrder: true,
};

/** Active, and inside its dates if it has any. */
export function couponLive(c: Coupon, now: Date = new Date()): boolean {
  if (!c.active) return false;
  if (c.startsAt && now < new Date(c.startsAt)) return false;
  if (c.endsAt && now > new Date(c.endsAt)) return false;
  return true;
}

/** Coupons a buyer can use right now. */
export function liveCoupons(now: Date = new Date()): Coupon[] {
  return offers.coupons.filter((c) => couponLive(c, now));
}

export function findCoupon(code: string, now: Date = new Date()): Coupon | undefined {
  const c = code.trim().toUpperCase();
  return offers.coupons.find((x) => x.code === c && couponLive(x, now));
}

/** DRAFT. The seasonal band at the top of the home page; null shows nothing. */
export const festive: { title: string; code: string } | null = { title: "New Year offer", code: "NEWYEAR27" };

export const REFERRAL_PATTERN = /^R-[A-Z2-9]{6}$/;
