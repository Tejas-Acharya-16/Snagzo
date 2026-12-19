import { FIXES, FIXES_ON, type Fix, type FixKind } from "@/config/fixes";
import type { Product } from "./products";

export type PieceFix = { kinds: FixKind[]; jobs: Fix[]; price: number; mayNotWork: boolean };

/** The fix on offer for a piece: every fixable flaw on it, priced together. Null if nothing can be fixed. */
export function fixFor(p: Product): PieceFix | null {
  if (!FIXES_ON || p.status !== "available") return null;
  const kinds = p.defects.map((d) => d.fix).filter((k): k is FixKind => k !== null);
  if (kinds.length === 0) return null;
  const jobs = kinds.map((k) => FIXES[k]);
  return { kinds, jobs, price: jobs.reduce((s, j) => s + j.price, 0), mayNotWork: jobs.some((j) => !j.sure) };
}

/** True when some flaws on the piece can be fixed and some cannot. */
export function partlyFixable(p: Product): boolean {
  const n = p.defects.filter((d) => d.fix !== null).length;
  return n > 0 && n < p.defects.length;
}
