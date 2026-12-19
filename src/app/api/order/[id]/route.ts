import { getStore } from "@/lib/server/store";
import { publicOrder } from "@/lib/server/orders";
import { api, json, overLimit } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const GET = api("order", async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (await overLimit(req, "order")) return json({ error: "Too many requests." }, 429);
  const { id } = await params;
  if (!/^SZ[A-Z0-9x]{8,20}$/i.test(id)) return json({ error: "Not found." }, 404);
  const store = getStore();
  if (!store) return json({ error: "Not found." }, 404);
  const o = await publicOrder(store, id);
  return o ? json(o) : json({ error: "Not found." }, 404);
});
