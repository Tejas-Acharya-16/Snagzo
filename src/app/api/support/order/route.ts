import { api, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { TrackBody, trackOrder } from "@/lib/support/orderLookup";

export const dynamic = "force-dynamic";

/** Read-only order status for the support chat. Needs the order number and the phone on the order. */
export const POST = api("support-order", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  // Tight limit: this is the one route where a guess can pay off.
  if (await overLimit(req, "track")) return json({ error: "Too many tries. Please wait a minute." }, 429);
  const body = await readBody(req, TrackBody);
  if (!body.ok) return body.res;
  const store = getStore();
  if (!store) return json({ found: false });
  return json(await trackOrder(store, body.data.orderId, body.data.phone));
});
