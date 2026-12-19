import { getStore } from "@/lib/server/store";
import { paidByWebhook } from "@/lib/server/orders";
import { verifyWebhookSignature } from "@/lib/server/razorpay";
import { api, json } from "@/lib/server/http";
import { kickPublisher } from "@/lib/server/events";

// Set this URL in the Razorpay dashboard with the events payment.captured and payment.failed,
// and the same secret as RAZORPAY_WEBHOOK_SECRET. It covers buyers who close the tab after paying.
// A 503 from here makes Razorpay send the webhook again later, which is what we want.
export const POST = api("webhook-razorpay", async (req: Request) => {
  const raw = await req.text();
  if (raw.length > 64 * 1024) return json({ error: "Too large." }, 413);
  const sig = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, sig)) return json({ error: "Bad signature." }, 401);
  const store = getStore();
  if (!store) return json({ error: "Store not set up." }, 503);

  let event: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };
  try { event = JSON.parse(raw); } catch { return json({ error: "Bad JSON." }, 400); }
  const pay = event.payload?.payment?.entity;
  if (!pay?.id || !pay.order_id) return json({ ok: true, ignored: true });

  if (event.event === "payment.captured") {
    const r = await paidByWebhook(store, pay.order_id, pay.id);
    return json({ ok: true, result: r });
  }
  if (event.event === "payment.failed") {
    const order = await store.getOrderByRazorpayId(pay.order_id);
    if (order) await store.markFailed(order.id);
    kickPublisher();
    return json({ ok: true });
  }
  return json({ ok: true, ignored: true });
});
