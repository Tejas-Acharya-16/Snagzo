import { site } from "@/config/site";
import { freeDelivery } from "@/lib/shippingText";
import { GRADES } from "@/lib/pricing";
import type { Product } from "@/lib/products";

/** Short, true facts beside the price, like a marketplace's offer strip. Each one comes from the site's settings. */
export function BuyHighlights({ p }: { p: Product }) {
  if (p.sample) return null;
  const items = [
    freeDelivery ? "Free delivery" : null,
    `${site.returns.windowDays}-day returns if it is not as shown`,
    "Original brand, label in the photos",
    `${GRADES[p.grade].label}${p.defects.every((d) => d.side === "inside") ? ", on the inside" : ""}`,
  ].filter(Boolean) as string[];
  return (
    <ul className="highlights" aria-label="At a glance">
      {items.map((t) => <li key={t}>{t}</li>)}
    </ul>
  );
}
