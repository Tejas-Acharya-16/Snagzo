import { getStore } from "@/lib/server/store";
import { api, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Pieces that are sold or being paid for right now, so pages can say so before checkout. */
export const GET = api("stock", async () => {
  const store = getStore();
  if (!store) return json({ unavailable: [] });
  return json({ unavailable: await store.unavailable() });
});
