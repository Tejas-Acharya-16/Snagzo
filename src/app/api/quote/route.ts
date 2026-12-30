import { getStore } from "@/lib/server/store";
import { QuoteBody, quote } from "@/lib/server/orders";
import { api, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";
import { shadowQuote } from "@/lib/server/core";

export const POST = api("quote", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "quote")) return json({ error: "Too many requests. Wait a minute." }, 429);
  const store = getStore();
  if (!store) return json({ error: "The shop is not set up for orders yet." }, 503);
  const body = await readBody(req, QuoteBody);
  if (!body.ok) return body.res;
  const r = await quote(store, body.data);
  if (!r.ok) return json({ error: r.error, unavailable: r.unavailable }, r.status);
  const { ctx, ...forBuyer } = r; // what the server read about the buyer's code stays on the server
  shadowQuote(req, { ids: body.data.ids, code: body.data.code, payment: body.data.payment, fixes: body.data.fixes, ctx }, r.quote);
  return json(forBuyer);
});
