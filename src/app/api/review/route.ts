import { getStore } from "@/lib/server/store";
import { ReviewIn, submitReview } from "@/lib/server/reviews";
import { api, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** A buyer's review from the order page. Saved for the owner to approve; never shown straight away. */
export const POST = api("review", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "review")) return json({ error: "Too many tries. Wait a minute and send it again." }, 429);
  const body = await readBody(req, ReviewIn);
  if (!body.ok) return body.res;
  const store = getStore();
  if (!store) return json({ error: "Reviews are not open yet." }, 503);
  const r = await submitReview(store, body.data);
  return r.ok ? json({ ok: true }) : json({ error: r.error }, r.status);
});
