import { getProduct } from "./products";
import { fixFor } from "./fixes";
import { maxQty } from "./qty";

export const BAG_KEY = "snagzo:bag:v1";
export const BAG_MAX = 10;
export const FIX_KEY = "snagzo:fix:v1";

/**
 * Reads whatever is in storage and keeps only ids that exist in the catalogue and
 * are still available. The list holds one id per unit, so two of a size is that id twice. Storage is untrusted: it can be empty, old, edited by hand
 * or corrupt, and none of that may break the page.
 */
export function sanitizeBag(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  // one id per unit: a size the owner has several of may repeat up to its limit, a one-of-a-kind piece never
  const counts = new Map<string, number>();
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== "string") continue;
    const p = getProduct(v);
    if (!p || p.status !== "available") continue;
    const n = counts.get(v) ?? 0;
    if (n >= maxQty(p)) continue;
    counts.set(v, n + 1);
    out.push(v);
    if (out.length >= BAG_MAX) break;
  }
  return out;
}

export function readBag(storage: Pick<Storage, "getItem"> | null): string[] {
  if (!storage) return [];
  try {
    const text = storage.getItem(BAG_KEY);
    return text ? sanitizeBag(JSON.parse(text)) : [];
  } catch {
    return [];
  }
}

export function writeBag(storage: Pick<Storage, "setItem"> | null, ids: string[]): void {
  if (!storage) return;
  try {
    storage.setItem(BAG_KEY, JSON.stringify(ids));
  } catch {
    // storage full or blocked: the bag still works for this visit
  }
}

/** Pieces the buyer wants fixed before dispatch. Untrusted like the bag: only real, fixable pieces stay. */
export function sanitizeFixes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const v of value) {
    if (typeof v !== "string") continue;
    const p = getProduct(v);
    if (p && fixFor(p) && !seen.has(v)) seen.add(v);
    if (seen.size >= BAG_MAX) break;
  }
  return [...seen];
}

export function readFixes(storage: Pick<Storage, "getItem"> | null): string[] {
  if (!storage) return [];
  try {
    const text = storage.getItem(FIX_KEY);
    return text ? sanitizeFixes(JSON.parse(text)) : [];
  } catch {
    return [];
  }
}

export function writeFixes(storage: Pick<Storage, "setItem"> | null, ids: string[]): void {
  if (!storage) return;
  try {
    storage.setItem(FIX_KEY, JSON.stringify(ids));
  } catch {
    // fine: the choice still works for this visit
  }
}
