import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { breakers, UpstreamError } from "./resilience";

// Razorpay keys live only in Cloudflare secrets, never in the repo:
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
// Use test keys (rzp_test_...) on previews and live keys only on production.

export function paymentsLive(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function publicKeyId(): string {
  return process.env.RAZORPAY_KEY_ID ?? "";
}

export async function createRazorpayOrder(amountRupees: number, receipt: string, notes: Record<string, string>): Promise<{ id: string; amount: number }> {
  const id = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!id || !secret) throw new Error("Razorpay keys are not set");
  // Behind the payments circuit breaker, never retried: a second POST would create a second Razorpay order.
  const res = await breakers.payments.run(async () => {
    const r = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64") },
      body: JSON.stringify({ amount: Math.round(amountRupees * 100), currency: "INR", receipt: receipt.slice(0, 40), notes }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new UpstreamError("payments", r.status);
    return r;
  });
  const data = (await res.json()) as { id?: unknown; amount?: unknown };
  if (typeof data.id !== "string" || typeof data.amount !== "number") throw new Error("Razorpay returned an unexpected order");
  return { id: data.id, amount: data.amount };
}

function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** Checkout signature: HMAC-SHA256 of "<our razorpay order id>|<payment id>" with the key secret. */
export function verifyPaymentSignature(razorpayOrderId: string, paymentId: string, signature: string, secret = process.env.RAZORPAY_KEY_SECRET ?? ""): boolean {
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(`${razorpayOrderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC-SHA256 of the raw request body with the webhook secret. */
export function verifyWebhookSignature(rawBody: string, signature: string, secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? ""): boolean {
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}
