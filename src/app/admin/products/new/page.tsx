import type { Metadata } from "next";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { ProductForm, type FormStart } from "@/components/admin/ProductForm";
import { requireAdmin } from "@/lib/server/admin/guard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add a piece" };

const START: FormStart = {
  editing: null,
  brand: "", title: "", category: "shirt", fit: "men", material: "", origin: "India",
  mrp: null, grade: "small", off: null, price: null, note: "", many: true,
  sizes: [], label: 1, photos: [],
  flaws: [{ image: 2, x: 50, y: 50, at: null, note: "", side: "outside", fix: null }],
};

export default async function NewPiece() {
  const user = await requireAdmin("/admin/products/new");
  return (
    <AdminFrame current="/admin/products" email={user.email}>
      <h1>Add a piece</h1>
      <p className="adm-sub">Fill this in once per model; each size you pick becomes its own listing with its own sold-out switch.</p>
      <ProductForm start={START} />
    </AdminFrame>
  );
}
