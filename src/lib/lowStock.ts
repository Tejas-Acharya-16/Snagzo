import type { Product } from "./products";

/**
 * Real low stock, from the owner's private count on /admin (stock_counts, 008_admin.sql).
 * Only listings he has several of ("stock": "many") can have a count; a one-of-a-kind piece is already "only this one".
 * A listing shows a number only while its count is between 1 and `at`. No count, or 0, shows nothing:
 * 0 never means "sold out" by itself, because the owner decides when a size is gone (a count can be wrong).
 */
export function fewLeft(counts: Record<string, unknown>, products: Product[], at: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of products) {
    if (p.sample || p.stock !== "many" || p.status !== "available") continue;
    const units = counts[p.id];
    if (typeof units === "number" && Number.isInteger(units) && units >= 1 && units <= at) out[p.id] = units;
  }
  return out;
}

/** "Only 2 left in size M." */
export function fewLine(units: number, size: string): string {
  return `Only ${units} left in size ${size}.`;
}

/** Keeps only what a browser may trust from /api/stock: listing ids with a small whole number. */
export function parseFew(raw: unknown, at: number): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(raw)) {
    if (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= at) out[id] = n;
  }
  return out;
}
