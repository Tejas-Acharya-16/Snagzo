import { getStore } from "@/lib/server/store";
import { QuoteBody, quote } from "@/lib/server/orders";
import { api, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";

export const POST = api("quote", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "quote")) return json({ error: "Too many requests. Wait a minute." }, 429);
  const store = getStore();
  if (!store) return json({ error: "The shop is not set up for orders yet." }, 503);
  const body = await readBody(req, QuoteBody);
  if (!body.ok) return body.res;
  const r = await quote(store, body.data);
  return r.ok ? json(r) : json({ error: r.error, unavailable: r.unavailable }, r.status);
});
