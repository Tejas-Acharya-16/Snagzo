import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { ProductForm } from "@/components/admin/ProductForm";
import { requireAdmin } from "@/lib/server/admin/guard";
import { currentCatalogue, data, repo } from "@/lib/server/admin/service";
import { inputFor, modelsFrom } from "@/lib/server/admin/listings";
import { allProducts, imageUrl, type Product } from "@/lib/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit a piece" };

export default async function EditPiece({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const user = await requireAdmin(`/admin/products/${key}`);
  let products: Product[];
  try {
    products = (await currentCatalogue(repo())).products;
  } catch {
    products = allProducts(false);
  }
  const model = modelsFrom(products).find((m) => m.key === key);
  if (!model) notFound();
  const counts = await data()?.stockCounts().catch(() => ({} as Record<string, number>)) ?? {};
  const input = inputFor(model, counts);
  const start = {
    ...input,
    photos: model.first.images.map((keep) => ({ keep, src: imageUrl(model.first, keep) })),
  };
  return (
    <AdminFrame current="/admin/products" email={user.email}>
      <p><Link href="/admin/products">All products</Link></p>
      <h1>{model.first.brand} {model.first.title}</h1>
      <ProductForm start={start} />
    </AdminFrame>
  );
}
