import { site } from "@/config/site";
import type { Product } from "./products";

/**
 * How many of one listing a buyer may take. A one-of-a-kind piece is always 1. A size the owner has several of
 * ("stock": "many") goes up to site.maxPerSize, and never past his own count when he has entered one.
 * known: the count the browser or server knows for this listing (1 or more), or undefined when there is none.
 */
export function maxQty(p: Pick<Product, "stock">, known?: number): number {
  if (p.stock !== "many") return 1;
  return typeof known === "number" && Number.isInteger(known) && known >= 1 ? Math.min(known, site.maxPerSize) : site.maxPerSize;
}

/** The bag keeps one id per unit; this folds it into lines in first-added order: [{ id, qty }]. */
export function groupIds(ids: string[]): { id: string; qty: number }[] {
  const lines = new Map<string, number>();
  for (const id of ids) lines.set(id, (lines.get(id) ?? 0) + 1);
  return [...lines].map(([id, qty]) => ({ id, qty }));
}

/** "piece" or "pieces" */
export const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;
