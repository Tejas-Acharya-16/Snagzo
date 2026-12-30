import { createHash } from "node:crypto";
import { getStore } from "@/lib/server/store";
import { CheckoutBody, placeOrder } from "@/lib/server/orders";
import { api, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";
import { orderIdFor, placeViaCore } from "@/lib/server/core";
import { kickPublisher } from "@/lib/server/events";
import { newOrderId } from "@/lib/server/store";
import { site } from "@/config/site";

const KEY = /^[A-Za-z0-9-]{16,64}$/;

/**
 * Places an order. With an Idempotency-Key header (the checkout page always sends one), a repeat of the same
 * request, from a double tap or a retry on a bad network, gets the first answer back instead of a second order.
 */
export const POST = api("checkout", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "checkout")) return json({ error: "Too many tries. Wait a minute." }, 429);
  const store = getStore();
  if (!store) return json({ error: "The shop is not set up for orders yet." }, 503);
  const body = await readBody(req, CheckoutBody);
  if (!body.ok) return body.res;

  const key = req.headers.get("idempotency-key");
  if (key !== null && !KEY.test(key)) return json({ error: "Bad idempotency key." }, 400);
  if (key) {
    const hash = createHash("sha256").update(JSON.stringify(body.data)).digest("hex");
    const claim = await store.idemClaim(key, "checkout", hash);
    if (claim.state === "done") {
      const replay = json(claim.response, claim.status);
      replay.headers.set("Idempotent-Replayed", "true");
      return replay;
    }
    if (claim.state === "busy") return json({ error: "Your order is still being placed. Wait a few seconds." }, 409);
    if (claim.state === "mismatch") return json({ error: "Your order changed. Please place it again." }, 422);
  }

  let status = 503;
  let payload: unknown = { error: "Could not place the order. Nothing was charged. Please try again." };
  try {
    // the Java Commerce Core places it when switched on and awake; otherwise the Worker does, with the same rules
    const viaCore = site.orderingOpen ? await placeViaCore(req, body.data, key ? await orderIdFor(key) : newOrderId()) : null;
    if (viaCore) {
      status = viaCore.status;
      payload = viaCore.payload;
      if (status === 200) kickPublisher();
    } else {
      const r = await placeOrder(store, body.data);
      status = r.ok ? 200 : r.status;
      payload = r.ok ? r : { error: r.error, unavailable: r.unavailable };
    }
  } finally {
    // Our own failures (5xx) free the key so the buyer can simply try again; every other answer is kept for a day.
    if (key) await (status >= 500 ? store.idemDrop(key) : store.idemSave(key, status, payload));
  }
  return json(payload, status);
}, "Could not place the order. Nothing was charged. Please try again in a minute.");
