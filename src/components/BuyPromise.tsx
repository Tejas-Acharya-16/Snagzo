import { site } from "@/config/site";
import { freeDelivery } from "@/lib/shippingText";
import type { Product } from "@/lib/products";

/**
 * One short promise right under the buy button, where the decision is made.
 * Every word comes from the site's settings, so it never promises more than the policy pages.
 */
export function BuyPromise({ p }: { p: Product }) {
  if (p.sample || p.status !== "available") return null;
  const s = site.shipping;
  const parts = [
    freeDelivery ? "Free delivery" : null,
    `arrives in ${s.karnatakaDays} in Karnataka`,
    site.cod ? "cash on delivery" : null,
    `${site.returns.windowDays}-day returns if it is not as shown`,
  ].filter(Boolean) as string[];
  const text = parts.join(", ");
  return (
    <p className="buy-promise">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" />
      </svg>
      <span>{text.charAt(0).toUpperCase() + text.slice(1)}.</span>
    </p>
  );
}
