"use client";

import Link from "next/link";
import { useSaved } from "@/lib/saved";
import { getProduct, type Product } from "@/lib/products";
import { ProductCard } from "./ProductCard";

export function SavedView() {
  const saved = useSaved();
  if (!saved.ready) return <p className="muted">Loading…</p>;
  const items = saved.ids.map((id) => getProduct(id)).filter((p): p is Product => Boolean(p));
  if (items.length === 0) {
    return (
      <div className="empty">
        <h2>Nothing saved yet.</h2>
        <p>Tap Save on a piece to keep it here for later. Saved pieces stay on this phone.</p>
        <div className="actions"><Link className="btn" href="/men">Shop men</Link><Link className="btn btn-ghost" href="/women">Shop women</Link></div>
      </div>
    );
  }
  return <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>;
}
