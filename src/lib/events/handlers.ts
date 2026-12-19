// What happens when an order changes. Today: tell the owner. Later: WhatsApp to the buyer (paid per message, so not yet).
import type { EventMessage } from "./types";
import type { Handler } from "./pipeline";

export type Notify = (text: string) => Promise<void>;

const rupees = (n: number) => "₹" + new Intl.NumberFormat("en-IN").format(n);

/** The owner's alert for one event. No phone number or address: the owner opens the order to see those. */
export function alertText(e: EventMessage): string {
  const n = e.data.pieces.length;
  const pieces = `${n} piece${n === 1 ? "" : "s"}`;
  if (e.type === "order.needs_refund") {
    return `Refund needed: order ${e.orderId}. The payment came in after the piece went to another buyer. Refund ${rupees(e.data.total)} from the Razorpay dashboard.`;
  }
  if (e.type === "order.cod_placed") return `New cash on delivery order ${e.orderId}: ${rupees(e.data.total)}, ${pieces}. Pack it today.`;
  return `New paid order ${e.orderId}: ${rupees(e.data.total)}, ${pieces}. Pack it today.`;
}

export const ALERT_TYPES: ReadonlySet<EventMessage["type"]> = new Set(["order.paid", "order.cod_placed", "order.needs_refund"]);

export function ownerAlerts(notify: Notify): Handler {
  return { name: "owner-alert", wants: (e) => ALERT_TYPES.has(e.type), run: (e) => notify(alertText(e)) };
}

/**
 * Owner alerts go to a Telegram chat when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set as Cloudflare secrets
 * (free; DRAFT until the owner says yes). Without them the alert is only written to the Worker log.
 */
export function makeNotifier(env: { TELEGRAM_BOT_TOKEN?: string; TELEGRAM_CHAT_ID?: string }, fetchImpl: typeof fetch = fetch): Notify {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chat = env.TELEGRAM_CHAT_ID?.trim();
  if (token && chat) {
    return async (text) => {
      const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
      });
      if (!res.ok) throw new Error(`telegram replied ${res.status}`);
    };
  }
  return async (text) => {
    console.log(JSON.stringify({ level: "info", msg: "owner alert (no alert channel set)", text }));
  };
}
