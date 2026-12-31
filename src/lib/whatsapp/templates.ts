// The WhatsApp message templates. Meta only delivers a business-started message if its template was approved first,
// so these texts must be submitted in WhatsApp Manager exactly as written here (docs/WHATSAPP.md lists them).
// DRAFT wording until the owner approves it. No countdowns, no "only 1 left" pressure (CLAUDE.md "Never").
import { site } from "@/config/site";

export type TemplateDef = {
  name: string;
  category: "UTILITY" | "MARKETING";
  /** body with {{1}}, {{2}} ... */
  body: string;
  /** quick-reply button labels, in order */
  quickReplies?: string[];
  /** one URL button: label and the URL, whose {{1}} is filled per message */
  url?: { label: string; href: string };
};

const orderPage = `${site.url}/order?id={{1}}`;

export const TEMPLATES = {
  codConfirm: {
    name: "snagzo_cod_confirm",
    category: "UTILITY",
    body: "Hi {{1}}, thanks for your Snagzo order {{2}}: {{3}}, cash on delivery. Tap Confirm order and we pack it. If you did not place this order, tap Cancel order.",
    quickReplies: ["Confirm order", "Cancel order"],
  },
  packed: {
    name: "snagzo_order_packed",
    category: "UTILITY",
    body: "Hi {{1}}, your Snagzo order {{2}} is packed. We will send the tracking number as soon as it ships.",
    url: { label: "See my order", href: orderPage },
  },
  shipped: {
    name: "snagzo_order_shipped",
    category: "UTILITY",
    body: "Hi {{1}}, your Snagzo order {{2}} has shipped with {{3}}. Tracking number: {{4}}.",
    url: { label: "Track my order", href: orderPage },
  },
  delivered: {
    name: "snagzo_order_delivered",
    category: "UTILITY",
    body: "Hi {{1}}, your Snagzo order {{2}} was delivered. How does it fit? You can rate your piece on your order page. If something is not as shown, reply here within {{3}} days.",
    url: { label: "Rate my piece", href: orderPage },
  },
  cartReminder: {
    name: "snagzo_cart_reminder",
    category: "MARKETING",
    body: "Hi {{1}}, your Snagzo order {{2}} was not paid, so nothing was charged. Your pieces: {{3}}. You can order them again from your bag whenever you like.",
    url: { label: "Open my bag", href: `${site.url}/bag` },
  },
} satisfies Record<string, TemplateDef>;
