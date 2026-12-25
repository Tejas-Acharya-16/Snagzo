"use client";

import { useEffect } from "react";
import { getProduct, type Product } from "@/lib/products";
import { rememberView, useRecent } from "@/lib/recent";
import { ProductCard } from "./ProductCard";

/** Notes that this piece was opened. Renders nothing. */
export function RememberView({ id }: { id: string }) {
  useEffect(() => { rememberView(id); }, [id]);
  return null;
}

/** "Recently viewed": the pieces this buyer opened lately, on this phone only. Hidden until there is something to show. */
export function RecentlyViewed({ except }: { except?: string }) {
  const { ids, ready } = useRecent();
  if (!ready) return null;
  const seen = new Set<string>();
  const items = ids
    .filter((id) => id !== except)
    .map((id) => getProduct(id))
    .filter((p): p is Product => Boolean(p))
    .filter((p) => { const k = p.group ?? p.id; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 4);
  if (items.length === 0) return null;
  return (
    <section className="wrap band-tight" aria-labelledby="recent-h">
      <div className="band-head"><h2 id="recent-h">Recently viewed</h2></div>
      <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  );
}
