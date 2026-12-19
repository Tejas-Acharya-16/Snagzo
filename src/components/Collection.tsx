import { Suspense } from "react";
import { ShopClient, ShopFallback } from "./ShopClient";
import { allProducts, type Gender } from "@/lib/products";
import { site } from "@/config/site";
import { ReviewsBand } from "./Reviews";
import { PromiseBand } from "./PromiseBand";

export function Collection({ gender, title, lede }: { gender?: Gender; title: string; lede: string }) {
  const products = allProducts(site.showSamples);
  return (
    <>
      <div className="wrap page">
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
        <Suspense fallback={<ShopFallback products={products} gender={gender} />}>
          <ShopClient products={products} gender={gender} />
        </Suspense>
      </div>
      <ReviewsBand compact />
      <PromiseBand />
    </>
  );
}
