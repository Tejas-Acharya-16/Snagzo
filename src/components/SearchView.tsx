"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CATEGORY_LABEL, allProducts, oneCardPerGroup, type Product } from "@/lib/products";
import { site } from "@/config/site";
import { ProductCard } from "./ProductCard";

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const words = (p: Product) => norm([p.brand, p.title, CATEGORY_LABEL[p.category], p.category, p.fit === "unisex" ? "men women" : p.fit, p.size, p.material ?? ""].join(" "));

/** Search over the pieces on the rack, as you type. Everything runs in the browser; nothing is sent anywhere. */
export function SearchView() {
  const [q, setQ] = useState(useSearchParams().get("q") ?? "");
  const all = useMemo(() => allProducts(site.showSamples), []);
  const terms = norm(q).split(" ").filter(Boolean);
  const hits = terms.length ? all.filter((p) => { const w = words(p); return terms.every((t) => w.includes(t)); }) : [];
  // buyable first, then sold out and samples
  const shown = oneCardPerGroup([...hits.filter((p) => p.status === "available"), ...hits.filter((p) => p.status !== "available")]);
  const ideas = useMemo(() => {
    const brands = [...new Set(all.filter((p) => !/^sample brand$/i.test(p.brand)).map((p) => p.brand))];
    const cats = [...new Set(all.map((p) => CATEGORY_LABEL[p.category]))];
    return [...cats, ...brands];
  }, [all]);
  const suggest = terms.length ? ideas.filter((x) => norm(x).includes(terms[terms.length - 1]!) && norm(x) !== norm(q)).slice(0, 6) : ideas.slice(0, 8);

  return (
    <div>
      <form role="search" className="search-box" onSubmit={(e) => e.preventDefault()}>
        <label className="sr-only" htmlFor="q">Search Snagzo</label>
        <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search shirts, jeans, brands…" autoFocus autoComplete="off" enterKeyHint="search" />
      </form>
      {suggest.length > 0 && (
        <ul className="search-ideas" aria-label="Suggestions">
          {suggest.map((s) => <li key={s}><button type="button" className="chip-btn" onClick={() => setQ(s)}>{s}</button></li>)}
        </ul>
      )}
      {terms.length > 0 && (
        <>
          <p className="count" role="status">{shown.length ? `${shown.length} ${shown.length === 1 ? "result" : "results"}` : "No pieces match yet."}</p>
          {shown.length > 0 ? (
            <div className="grid">{shown.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          ) : (
            <p className="muted">Try a brand or a type, like shirt or jeans. <Link href="/shop">See every piece</Link></p>
          )}
        </>
      )}
    </div>
  );
}
