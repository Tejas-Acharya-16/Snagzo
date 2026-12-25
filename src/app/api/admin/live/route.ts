import { getProduct } from "@/lib/products";
import { api, json } from "@/lib/server/http";
import { adminCheck } from "@/lib/server/admin/route";
import { listingSig } from "@/lib/server/admin/listings";

export const dynamic = "force-dynamic";

/**
 * Is a saved change on the running site yet? Each deploy bundles its own products.json, so this answers from the
 * version of the site that is serving right now. The admin page asks every few seconds after a save.
 */
export const GET = api("admin-live", async (req) => {
  const who = await adminCheck(req);
  if (!who.ok) return who.res;
  const url = new URL(req.url);
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter((x) => /^[a-z0-9-]{3,32}$/.test(x)).slice(0, 8);
  const want = url.searchParams.get("status");
  const sig = url.searchParams.get("sig");
  const live = ids.length > 0 && ids.every((id) => {
    const p = getProduct(id);
    return p && (!want || p.status === want);
  }) && (!sig || listingSig(getProduct(ids[0]!)!) === sig);
  return json({ live });
});
