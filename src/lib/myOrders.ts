/** Order numbers placed from this browser, newest first, kept only on this device (no accounts on Snagzo). */
export const ORDERS_KEY = "snagzo:orders:v1";
const MAX = 20;
export const ORDER_ID = /^SZ[A-Z0-9x]{8,20}$/i;

export type MyOrder = { id: string; at: string };

/** Pure: clean whatever is stored (it is untrusted) into a list of valid orders. */
export function parseOrders(raw: string | null): MyOrder[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    const seen = new Set<string>();
    const out: MyOrder[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const { id, at } = x as { id?: unknown; at?: unknown };
      if (typeof id !== "string" || !ORDER_ID.test(id) || seen.has(id.toUpperCase())) continue;
      const when = typeof at === "string" && !Number.isNaN(Date.parse(at)) ? at : "";
      seen.add(id.toUpperCase());
      out.push({ id: id.toUpperCase(), at: when });
      if (out.length === MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Pure: put this order first, keep the rest, at most MAX. */
export function withOrder(list: MyOrder[], order: MyOrder): MyOrder[] {
  const id = order.id.toUpperCase();
  return [{ id, at: order.at }, ...list.filter((o) => o.id !== id)].slice(0, MAX);
}

export function readMyOrders(): MyOrder[] {
  try { return parseOrders(window.localStorage.getItem(ORDERS_KEY)); } catch { return []; }
}

export function rememberOrder(order: MyOrder) {
  if (!ORDER_ID.test(order.id)) return;
  try { window.localStorage.setItem(ORDERS_KEY, JSON.stringify(withOrder(readMyOrders(), order))); } catch { /* storage blocked */ }
}

/** Where an order is, as steps the buyer recognises. null for orders that never went ahead. */
export const ORDER_STEPS = ["Ordered", "Packed", "On the way", "Delivered"] as const;
const STEP_OF: Record<string, number> = { paid: 0, cod_placed: 0, packed: 1, shipped: 2, delivered: 3 };
export function orderStep(status: string): number | null {
  return status in STEP_OF ? STEP_OF[status]! : null;
}

/** Statuses where the buyer can still ask us to stop the order (it has not left). */
export function canAskCancel(status: string): boolean {
  return status === "paid" || status === "cod_placed" || status === "packed";
}

/** A mailto link with the order number already in the subject and a short start to the message. */
export function helpMail(to: string, kind: "cancel" | "return" | "question", orderId: string): string {
  const subject = { cancel: `Cancel order ${orderId}`, return: `Return for order ${orderId}`, question: `Question about order ${orderId}` }[kind];
  const body = {
    cancel: `Hi Snagzo,\n\nPlease cancel my order ${orderId}.\n\nName:\nPhone number used for the order:\n`,
    return: `Hi Snagzo,\n\nI would like to return a piece from order ${orderId}.\n\nWhich piece:\nWhat is wrong (please attach photos):\nPhone number used for the order:\n`,
    question: `Hi Snagzo,\n\nMy question about order ${orderId}:\n\n`,
  }[kind];
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
