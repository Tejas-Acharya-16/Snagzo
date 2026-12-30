import { allProducts } from "@/lib/products";
import { api } from "@/lib/server/http";

/**
 * What the Friday alert shows: how many pieces went up in the last week. The push itself carries nothing (no
 * encryption needed, nothing personal on the wire); the service worker asks here what to say.
 */
export const GET = api("drops-latest", async () => {
  const since = Date.now() - 7 * 24 * 3600 * 1000;
  const fresh = allProducts(false).filter((p) => p.status === "available" && Date.parse(p.addedAt) >= since);
  const n = fresh.length;
  const body = n === 0 ? "See what is new on Snagzo." : `${n} new piece${n === 1 ? "" : "s"} this week. Each size is limited.`;
  return Response.json({ count: n, title: "The Friday drop is live", body, url: "/shop?sort=new" }, { headers: { "Cache-Control": "public, max-age=300" } });
});
