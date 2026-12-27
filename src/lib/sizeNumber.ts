import type { Category } from "@/lib/products";

/**
 * The Indian number size that goes with a letter size, shown beside it ("M · 40") so buyers who shop by number
 * can pick at a glance. Owner's ask (27 Dec 2026). These are the usual Indian size numbers, not measurements of
 * the piece: tops use chest size in inches, bottoms use waist size in inches. Change the tables here to change
 * them everywhere on the site. A size that is already a number (jeans 32) shows as it is.
 */
type Kind = { category: Category | string; fit: "men" | "women" | "unisex" | string };

const BOTTOMS = new Set(["jeans", "trousers", "joggers", "skirt"]);

const LETTERS = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"] as const;
const TOPS_MEN = [36, 38, 40, 42, 44, 46, 48];
const TOPS_WOMEN = [32, 34, 36, 38, 40, 42, 44];
const BOTTOMS_MEN = [26, 28, 30, 32, 34, 36, 38];
const BOTTOMS_WOMEN = [24, 26, 28, 30, 32, 34, 36];

const ALIASES: Record<string, string> = { "2XL": "XXL", "3XL": "XXXL" };

/** The number for a letter size, or null when the size is already a number or not a standard letter. */
export function sizeNumber(size: string, kind?: Kind | null): number | null {
  const key = size.trim().toUpperCase();
  const i = LETTERS.indexOf((ALIASES[key] ?? key) as (typeof LETTERS)[number]);
  if (i < 0) return null;
  const bottoms = kind ? BOTTOMS.has(kind.category) : false;
  const women = kind?.fit === "women";
  const table = bottoms ? (women ? BOTTOMS_WOMEN : BOTTOMS_MEN) : women ? TOPS_WOMEN : TOPS_MEN;
  return table[i] ?? null;
}

/** "M · 40" for a letter size, or the size as it is. */
export function sizeLabel(size: string, kind?: Kind | null): string {
  const n = sizeNumber(size, kind);
  return n === null ? size : `${size} · ${n}`;
}

/** For screen readers and running text: "M (40)". */
export function sizeSpoken(size: string, kind?: Kind | null): string {
  const n = sizeNumber(size, kind);
  return n === null ? size : `${size} (${n})`;
}

/** What the number means, for a note beside the size table. */
export function sizeNumberNote(kind?: Kind | null): string {
  return kind && BOTTOMS.has(kind.category) ? "waist size in inches" : "chest size in inches";
}
