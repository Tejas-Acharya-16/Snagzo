import { getStore } from "@/lib/server/store";
import { adminData } from "@/lib/server/admin/data";
import { api, json } from "@/lib/server/http";
import { allProducts } from "@/lib/products";
import { fewLeft } from "@/lib/lowStock";
import { site } from "@/config/site";

export const dynamic = "force-dynamic";

/**
 * Pieces that are sold or being paid for right now, so pages can say so before checkout, and `few`: sizes the
 * owner has only a few of by his own count (1 to site.lowStockAt). The full counts never leave the server.
 */
export const GET = api("stock", async () => {
  const store = getStore();
  const unavailable = store ? await store.unavailable() : [];
  let few: Record<string, number> = {};
  try {
    const d = adminData();
    if (d) few = fewLeft(await d.stockCounts(), allProducts(false), site.lowStockAt);
  } catch {
    // the low-stock line is a nice-to-have; a database hiccup must not hide what is sold
  }
  return json({ unavailable, few });
});
