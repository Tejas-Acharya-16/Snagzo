"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { placeFlaws } from "@/lib/fit";
import { useEffect, useMemo, useState } from "react";
import { ProductCard } from "./ProductCard";
import { GRADES, GRADE_ORDER, type Grade } from "@/lib/pricing";
import { BUDGETS } from "@/lib/budgets";
import { CATEGORY_LABEL, brandSlug, forGender, offOf, priceOf, type Category, type Gender, type Product, oneCardPerGroup } from "@/lib/products";

const SORTS = ["new", "price-low", "price-high", "discount"] as const;
type Sort = (typeof SORTS)[number];
const BUDGET_TEXT = BUDGETS.map(String);
const FORS = ["men", "women"] as const;

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

type Filters = { gender: Gender | null; grade: Grade | null; category: string | null; brand: string | null; size: string | null; max: number | null; sort: Sort; hideSold: boolean; inside: boolean; unseen: boolean };
const DEFAULTS: Filters = { gender: null, grade: null, category: null, brand: null, size: null, max: null, sort: "new", hideSold: false, inside: false, unseen: false };

// Everything in the address bar is untrusted: only known values are used.
function readFilters(params: URLSearchParams, categories: string[], sizes: string[], brands: string[], fixedGender: Gender | null): Filters {
  const max = pick(params.get("max"), BUDGET_TEXT);
  return {
    gender: fixedGender ?? pick(params.get("for"), FORS),
    grade: pick<Grade>(params.get("grade"), GRADE_ORDER),
    category: pick(params.get("cat"), categories),
    brand: pick(params.get("brand"), brands),
    size: pick(params.get("size"), sizes),
    max: max ? Number(max) : null,
    sort: pick(params.get("sort"), SORTS) ?? "new",
    hideSold: params.get("sold") === "0",
    inside: params.get("side") === "inside",
    unseen: params.get("side") === "unseen",
  };
}

/** "3 pieces", "2 pieces, 1 sold out" or "11 sold out": sold-out pieces show, but are not counted as ones you can buy */
function countText(list: Product[]): string {
  const sold = list.filter((p) => p.status === "sold").length;
  const open = list.length - sold;
  if (open === 0 && sold > 0) return `${sold} sold out`;
  const main = `${open} ${open === 1 ? "piece" : "pieces"}`;
  return main + (sold ? `, ${sold} sold out` : "");
}

function toQuery(f: Filters, fixedGender: Gender | null): string {
  const q = new URLSearchParams();
  if (f.gender && !fixedGender) q.set("for", f.gender);
  if (f.category) q.set("cat", f.category);
  if (f.brand) q.set("brand", f.brand);
  if (f.grade) q.set("grade", f.grade);
  if (f.size) q.set("size", f.size);
  if (f.max) q.set("max", String(f.max));
  if (f.sort !== "new") q.set("sort", f.sort);
  if (f.hideSold) q.set("sold", "0");
  if (f.inside) q.set("side", "inside");
  else if (f.unseen) q.set("side", "unseen");
  return q.toString();
}

type Props = { products: Product[]; gender?: Gender };

function useOptions(products: Product[], gender: Gender | null) {
  return useMemo(() => {
    const scoped = gender ? products.filter((p) => forGender(p, gender)) : products;
    const categories = [...new Set(scoped.map((p) => p.category))];
    const sizes = [...new Set(scoped.map((p) => p.size))].sort((a, b) => (Number(a) || 0) - (Number(b) || 0) || a.localeCompare(b));
    const brandNames = new Map(scoped.filter((p) => !/^sample brand$/i.test(p.brand)).map((p) => [brandSlug(p.brand), p.brand]));
    const brands = [...brandNames.keys()].sort();
    return { scoped, categories, sizes, brands, brandNames };
  }, [products, gender]);
}

export function ShopClient({ products, gender }: Props) {
  const pathname = usePathname();
  const params = useSearchParams();
  const fixed = gender ?? null;
  const { categories, sizes, brands } = useOptions(products, fixed);

  // Local state answers the tap at once; the address bar follows so a filtered list can be shared.
  const [filters, setFilters] = useState<Filters>(() => readFilters(new URLSearchParams(params.toString()), categories, sizes, brands, fixed));
  useEffect(() => {
    setFilters(readFilters(new URLSearchParams(params.toString()), categories, sizes, brands, fixed));
  }, [params, categories, sizes, brands, fixed]);

  function update(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    setFilters(next);
    const qs = toQuery(next, fixed);
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  }
  const clear = () => update({ ...DEFAULTS, gender: fixed });

  return <ShopView products={products} fixed={fixed} filters={filters} update={update} clear={clear} />;
}

/** Server-rendered first paint: the unfiltered list, same markup, so nothing jumps when filters load. */
export function ShopFallback({ products, gender }: Props) {
  const fixed = gender ?? null;
  return <ShopView products={products} fixed={fixed} filters={{ ...DEFAULTS, gender: fixed }} update={() => {}} clear={() => {}} />;
}

/** Every flaw is inside, or sits where clothes hide it when worn (under the arm, at the hem, on the back, at a cuff). Same rules as Fit Studio. */
function hardToSee(p: Product): boolean {
  return placeFlaws(p).every((f) => f.visibility !== "seen");
}

type ViewProps = { products: Product[]; fixed: Gender | null; filters: Filters; update: (patch: Partial<Filters>) => void; clear: () => void };

function ShopView({ products, fixed, filters, update, clear }: ViewProps) {
  const { gender, grade, category, brand, size, max, sort, hideSold, inside, unseen } = filters;
  const { scoped, categories, sizes, brands, brandNames } = useOptions(products, gender);
  const [open, setOpen] = useState(false);

  const shown = useMemo(() => {
    let list = scoped.filter(
      (p) =>
        (!grade || p.grade === grade) && (!category || p.category === category) && (!brand || brandSlug(p.brand) === brand) && (!size || p.size === size) &&
        (!max || priceOf(p) <= max) && (!hideSold || p.status !== "sold") &&
        (!inside || p.defects.every((d) => d.side === "inside")) &&
        (!unseen || hardToSee(p)),
    );
    if (sort === "price-low") list = [...list].sort((a, b) => priceOf(a) - priceOf(b));
    if (sort === "price-high") list = [...list].sort((a, b) => priceOf(b) - priceOf(a));
    if (sort === "discount") list = [...list].sort((a, b) => (offOf(b) ?? 0) - (offOf(a) ?? 0));
    // sold-out pieces stay in view (they show what goes fast) but always after the ones you can buy
    return oneCardPerGroup([...list.filter((p) => p.status !== "sold"), ...list.filter((p) => p.status === "sold")]);
  }, [scoped, grade, category, brand, size, max, sort, hideSold, inside, unseen]);

  // pieces you can buy anywhere in the shop, one card per model, for the note on a page where everything is sold out
  const openElsewhere = useMemo(() => oneCardPerGroup(products.filter((p) => p.status === "available")).length, [products]);
  const active = [grade, brand, size, max, hideSold || null, inside || null, unseen || null].filter(Boolean).length;
  const anyFilter = Boolean(active || category || sort !== "new" || (!fixed && gender));

  return (
    <>
      {!fixed && (
        <div className="seg-tabs" role="group" aria-label="Who it is for">
          <button type="button" aria-pressed={!gender} onClick={() => update({ gender: null, category: null, size: null })}>All</button>
          <button type="button" aria-pressed={gender === "men"} onClick={() => update({ gender: "men", category: null, size: null })}>Men</button>
          <button type="button" aria-pressed={gender === "women"} onClick={() => update({ gender: "women", category: null, size: null })}>Women</button>
        </div>
      )}

      <div className="cat-chips" role="group" aria-label="Category">
        <button type="button" aria-pressed={!category} onClick={() => update({ category: null })}>All</button>
        {categories.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} onClick={() => update({ category: category === c ? null : c })}>
            {CATEGORY_LABEL[c as Category]}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <button type="button" className="filter-toggle" aria-expanded={open} aria-controls="filter-panel" onClick={() => setOpen(!open)}>
          Filter{active ? ` (${active})` : ""}
        </button>
        <p className="count" role="status">{countText(shown)}</p>
        <label className="sort">
          <span className="sr-only">Sort</span>
          <select value={sort} onChange={(e) => update({ sort: pick(e.target.value, SORTS) ?? "new" })}>
            <option value="new">Newest</option>
            <option value="price-low">Price: low to high</option>
            <option value="price-high">Price: high to low</option>
            <option value="discount">Biggest discount</option>
          </select>
        </label>
      </div>

      <form id="filter-panel" className={`filter-panel${open ? " open" : ""}`} onSubmit={(e) => e.preventDefault()} aria-label="Filters">
        <fieldset className="chips">
          <legend>Flaw</legend>
          <button type="button" aria-pressed={!grade} onClick={() => update({ grade: null })}>Any</button>
          {GRADE_ORDER.filter((g) => g === grade || scoped.some((p) => p.grade === g && p.status !== "sold")).map((g) => (
            <button key={g} type="button" aria-pressed={grade === g} onClick={() => update({ grade: grade === g ? null : g })}>
              {GRADES[g].label.replace(" flaw", "")}
            </button>
          ))}
        </fieldset>
        {brands.length > 0 && (
          <label>
            <span>Brand</span>
            <select value={brand ?? ""} onChange={(e) => update({ brand: pick(e.target.value, brands) })}>
              <option value="">Any brand</option>
              {brands.map((b) => <option key={b} value={b}>{brandNames.get(b)}</option>)}
            </select>
          </label>
        )}
        <label>
          <span>Size</span>
          <select value={size ?? ""} onChange={(e) => update({ size: pick(e.target.value, sizes) })}>
            <option value="">Any</option>
            {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label>
          <span>Budget</span>
          <select value={max ?? ""} onChange={(e) => { const v = pick(e.target.value, BUDGET_TEXT); update({ max: v ? Number(v) : null }); }}>
            <option value="">Any price</option>
            {BUDGETS.map((b) => <option key={b} value={b}>Up to ₹{b}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={inside} onChange={(e) => update({ inside: e.target.checked, unseen: false })} />
          <span>Only flaws on the inside</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={unseen} onChange={(e) => update({ unseen: e.target.checked, inside: false })} />
          <span>Flaws hard to see when worn</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={hideSold} onChange={(e) => update({ hideSold: e.target.checked })} />
          <span>Hide sold-out pieces</span>
        </label>
        {anyFilter && <button type="button" className="link-btn" onClick={clear}>Clear all</button>}
      </form>

      {shown.length > 0 && !shown.some((p) => p.status !== "sold") && (
        <div className="none-open" role="note">
          <p><strong>Nothing here is in stock right now.</strong> Sold-out pieces stay up so you can see what comes in. New pieces drop every Friday.</p>
          {openElsewhere > 0 && (
            <a className="btn btn-dark" href="/shop?sold=0">{openElsewhere === 1 ? "See the piece in stock" : `See the ${openElsewhere} pieces in stock`}</a>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="empty">
          <h2>Nothing matches those filters.</h2>
          <p>Most pieces are one of a kind, so the rack changes often. Try a bigger budget or another size.</p>
          {anyFilter && <button type="button" className="btn" onClick={clear}>Clear filters</button>}
        </div>
      ) : (
        <>
          {/* Keeps the heading order h1 > h2 > h3 for screen readers and search engines; the count is visible in the filters. */}
          <h2 className="sr-only">{shown.length} {shown.length === 1 ? "piece" : "pieces"}</h2>
          <div className="grid">
            {shown.map((p, i) => <ProductCard key={p.id} p={p} first={i < 2} />)}
          </div>
        </>
      )}
    </>
  );
}
