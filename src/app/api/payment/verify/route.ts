import { getStore } from "@/lib/server/store";
import { VerifyBody, confirmPayment } from "@/lib/server/orders";
import { api, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";

// If this fails after a real payment, the money is safe: Razorpay's webhook confirms the order on its own.
export const POST = api("payment-verify", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "verify")) return json({ error: "Too many tries. Wait a minute." }, 429);
  const store = getStore();
  if (!store) return json({ error: "The shop is not set up for orders yet." }, 503);
  const body = await readBody(req, VerifyBody);
  if (!body.ok) return body.res;
  const r = await confirmPayment(store, body.data);
  return r.ok ? json({ ok: true }) : json({ error: r.error }, r.status);
}, "Your payment is safe. We could not confirm it this second; it confirms on its own within a few minutes. Check your order page then.");
