import Link from "next/link";
import type { Metadata } from "next";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { SizeControls } from "@/components/admin/SizeControls";
import { requireAdmin } from "@/lib/server/admin/guard";
import { currentCatalogue, data, repo } from "@/lib/server/admin/service";
import { modelsFrom } from "@/lib/server/admin/listings";
import { allProducts, imageUrl, priceOf, type Product } from "@/lib/products";
import { GRADES, inr } from "@/lib/pricing";
import { sizeLabel } from "@/lib/sizeNumber";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Products" };

export default async function AdminProducts() {
  const user = await requireAdmin("/admin/products");
  let products: Product[] = allProducts(false);
  let fromRepo = true;
  try {
    products = (await currentCatalogue(repo())).products;
  } catch {
    fromRepo = false;
  }
  const counts = await data()?.stockCounts().catch(() => ({} as Record<string, number>)) ?? {};
  const models = modelsFrom(products);
  const live = new Set(allProducts(false).map((p) => p.id));

  return (
    <AdminFrame current="/admin/products" email={user.email}>
      <h1>Products</h1>
      <p className="adm-sub">Switch a size to sold out when it runs out. The count next to it is only for you; shoppers never see it.</p>
      <p><Link className="adm-btn lime" href="/admin/products/new">Add a piece</Link></p>
      {!fromRepo && <p className="adm-msg err">Showing the pieces on the live shop. Saving changes needs the GITHUB_TOKEN secret (docs/ADMIN.md, step 4).</p>}
      {models.length === 0 && <p className="adm-empty">No real pieces yet. Add your first one.</p>}
      {models.map((m) => {
        const f = m.first;
        const waiting = m.listings.some((p) => !live.has(p.id));
        return (
          <article key={m.key} className="adm-card adm-model">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl(f, f.images[0] ?? "")} alt="" loading="lazy" />
            <div>
              <h3>{f.brand} {f.title}</h3>
              <p className="adm-sub" style={{ margin: 0 }}>
                {inr(priceOf(f))} {f.mrp !== null && <s>{inr(f.mrp)}</s>} · {GRADES[f.grade].label.toLowerCase()} · {f.stock === "many" ? "several per size" : "one piece per size"}
                {waiting && <> · <span className="adm-chip warn">updating on the shop</span></>}
              </p>
            </div>
            <div className="adm-sizes">
              {m.listings.map((p) => (
                <SizeControls key={p.id} id={p.id} size={p.size} label={sizeLabel(p.size, p)} status={p.status} units={counts[p.id] ?? null} />
              ))}
            </div>
            <p className="links">
              <Link href={`/admin/products/${m.key}`}>Edit</Link>
              {live.has(f.id) && <Link href={`/p/${f.id}`} target="_blank" rel="noopener">Open on the shop</Link>}
            </p>
          </article>
        );
      })}
    </AdminFrame>
  );
}
