import { inr, GRADES } from "./pricing";
import { priceOf, type Product } from "./products";
import { site } from "@/config/site";

/** Builds a wa.me link, or null while no WhatsApp number is set. */
function link(text: string): string | null {
  if (!site.whatsapp) return null;
  if (!/^\d{10,15}$/.test(site.whatsapp)) return null;
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
}

export function dropAlertLink(): string | null {
  return link("Hi Snagzo, please add me to the drop alert for the first drop.");
}

/** A question about one piece. Built from catalogue data only, like the order message. */
export function askLink(p: Product): string | null {
  return link(`Hi Snagzo, I have a question about ${p.brand} ${p.title}, size ${p.size} (ref ${p.id}).`);
}

export function shippingFor(subtotal: number): number {
  return subtotal >= site.shipping.freeAbove ? 0 : site.shipping.flat;
}

/**
 * The order message is built only from catalogue data (never from free text),
 * so nothing a visitor types can change what is sent.
 */
export function orderMessage(items: Product[]): string {
  const lines = items.map((p, i) => {
    return `${i + 1}. ${p.brand} ${p.title} | size ${p.size} | ${GRADES[p.grade].label} | ${inr(priceOf(p))} | ref ${p.id}`;
  });
  const subtotal = items.reduce((s, p) => s + priceOf(p), 0);
  const ship = shippingFor(subtotal);
  return [
    "Hi Snagzo, I want to reserve:",
    ...lines,
    `Pieces: ${inr(subtotal)}. Shipping: ${ship === 0 ? "free" : inr(ship)}. Total: ${inr(subtotal + ship)}.`,
    "Please confirm they are still available and tell me how to pay.",
  ].join("\n");
}

export function orderLink(items: Product[]): string | null {
  if (items.length === 0) return null;
  return link(orderMessage(items));
}
