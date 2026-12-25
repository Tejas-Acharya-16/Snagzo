import { site } from "@/config/site";

/** Free delivery on every order when the flat fee is 0 (owner's call, 25 Dec). */
export const freeDelivery = site.shipping.flat === 0;

/** A few words for badges and trust rows. */
export function shippingShort(): string {
  return freeDelivery ? "Free delivery" : `Free above ₹${site.shipping.freeAbove}`;
}

/** One sentence for the policy page, FAQ and support answers. */
export function shippingSentence(): string {
  return freeDelivery
    ? "Delivery is free on every order."
    : `Shipping is ₹${site.shipping.flat} per order, free when your pieces add up to ₹${site.shipping.freeAbove.toLocaleString("en-IN")} or more.`;
}
