import "server-only";
import { z } from "zod";
import raw from "@/data/products.json";
import { ProductSchema, type Product } from "@/lib/products";
import { getStore, MemoryStore } from "@/lib/server/store";
import { catalogueRepo, CatalogueError, type CatalogueRepo } from "./catalogue";
import { adminData, MemoryAdminData, type AdminData } from "./data";

/** The catalogue the admin page edits: the newest one in the repository, which can be ahead of the running site. */
export async function currentCatalogue(repo: CatalogueRepo): Promise<{ raw: unknown[]; products: Product[] }> {
  const { products } = await repo.read();
  return { raw: products, products: z.array(ProductSchema).parse(products) };
}

export function repo(): CatalogueRepo {
  const r = catalogueRepo(() => structuredClone(raw) as unknown[]);
  if (!r) throw new CatalogueError("not-set-up", "Saving listings needs the GITHUB_TOKEN secret (docs/ADMIN.md).");
  return r;
}

/** The admin numbers; in test mode tied to the in-memory store so orders show on the dashboard too. */
export function data(): AdminData | null {
  const d = adminData();
  const store = getStore();
  if (d instanceof MemoryAdminData && store instanceof MemoryStore) {
    d.ordersFor = () => [...store.orders.values()].map((o) => ({
      id: o.id, createdAt: o.createdAt, status: o.status, payment: o.payment, total: o.quote.total, items: o.items,
    }));
    d.setStatus = (id, status) => store.adminSetStatus(id, status as Parameters<MemoryStore["adminSetStatus"]>[1]);
  }
  return d;
}

export function catalogueErrorMessage(e: unknown): { status: number; error: string } | null {
  if (!(e instanceof CatalogueError)) return null;
  if (e.kind === "not-set-up") return { status: 503, error: "Saving listings is not set up yet: add the GITHUB_TOKEN secret in Cloudflare (docs/ADMIN.md)." };
  if (e.kind === "busy") return { status: 409, error: "Someone saved at the same moment. Press Save again." };
  return { status: 502, error: "GitHub didn't take the change just now. Press Save again in a minute." };
}
