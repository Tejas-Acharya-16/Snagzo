import "server-only";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { OrderStatus, Store } from "@/lib/server/store";
import { site } from "@/config/site";

/**
 * "Track my order" for the support chat. Read only.
 * The visitor must give the order number AND the phone number on the order. A wrong guess of either
 * returns the same answer as an order that does not exist, so the form cannot be used to find out
 * which order numbers exist. The reply never contains the phone number or any part of the address.
 */

export const TrackBody = z.object({
  orderId: z.string().trim().regex(/^SZ[A-Z0-9x]{8,20}$/i, "Check the order number"),
  // Drop a +91, 91 or 0 prefix only when exactly 10 digits follow: a plain mobile number can itself start with 91.
  phone: z.string().trim().transform((s) => {
    const d = s.replace(/[\s-]/g, "");
    return d.match(/^(?:\+91|91|0)(\d{10})$/)?.[1] ?? d;
  }).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter the 10-digit mobile number")),
});

const STATUS: Record<OrderStatus, { label: string; text: string }> = {
  pending_payment: { label: "Waiting for payment", text: "We have not received the payment yet. Your pieces are held for a short time while you pay. If the payment went through, wait a few minutes and check again." },
  paid: { label: "Paid", text: `Payment received. We send every order out the day it is paid, and you get the tracking details by SMS, WhatsApp or email. Delivery in Bengaluru is within ${site.shipping.express.minutes} minutes for orders paid in the hours we say on the shipping page.` },
  cod_placed: { label: "Placed, pay on delivery", text: "Your order is placed and you pay when it arrives. We send the tracking details by SMS, WhatsApp or email." },
  failed: { label: "Payment failed", text: "The payment did not go through, so the pieces were released. If money was taken from your account, it comes back to you automatically; write to us with your order number if it does not." },
  cancelled: { label: "Cancelled", text: "This order was cancelled. If you paid, the refund goes to the way you paid." },
  needs_refund: { label: "Refund due", text: "Your payment reached us after another buyer got this piece, so we could not keep it for you. Your money is refunded to the way you paid. Write to us with your order number if it does not arrive." },
  packed: { label: "Packed", text: "Your order is packed and waits for the courier. You get the tracking details by SMS, WhatsApp or email when it leaves." },
  shipped: { label: "On the way", text: "Your order is with the courier. The tracking details are on your order page and in the message we sent." },
  delivered: { label: "Delivered", text: "Your order was delivered. If something is not as described, write to us with your order number within the return window on the returns page." },
  refunded: { label: "Refunded", text: "We sent your refund to the way you paid. Banks usually show it within a few working days. Write to us with your order number if it does not arrive." },
};

export type TrackResult =
  | { found: false }
  | { found: true; id: string; status: OrderStatus; statusLabel: string; statusText: string; placedOn: string; total: number; items: { brand: string; title: string; size: string }[] };

function sameDigits(a: string, b: string): boolean {
  const x = Buffer.from(a.replace(/\D/g, "").slice(-10).padStart(10, "0"));
  const y = Buffer.from(b.replace(/\D/g, "").slice(-10).padStart(10, "0"));
  return x.length === y.length && timingSafeEqual(x, y);
}

function dateIN(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export async function trackOrder(store: Store, orderId: string, phone: string): Promise<TrackResult> {
  const o = await store.getOrder(orderId);
  // Compare against a dummy when the order is missing, so both paths do the same work.
  const ok = sameDigits(phone, o?.phone ?? "0000000000");
  if (!o || !ok) return { found: false };
  const s = STATUS[o.status];
  return {
    found: true,
    id: o.id,
    status: o.status,
    statusLabel: s.label,
    statusText: s.text,
    placedOn: dateIN(o.createdAt),
    total: o.quote.total,
    items: o.items.map((i) => ({ brand: i.brand, title: i.title, size: i.size })),
  };
}
