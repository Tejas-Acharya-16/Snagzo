import { describe, expect, it } from "vitest";
import { allProducts, withSampleStock, withTestStock } from "@/lib/products";

describe("sample pieces sold out once real pieces are on sale", () => {
  const list = allProducts();
  it("marks every sample sold and leaves real pieces as they are", () => {
    const out = withSampleStock(list, true);
    expect(out.filter((p) => p.sample).every((p) => p.status === "sold")).toBe(true);
    for (const p of out.filter((x) => !x.sample)) expect(p.status).toBe(list.find((x) => x.id === p.id)!.status);
  });
  it("changes nothing when switched off", () => {
    expect(withSampleStock(list, false)).toEqual(list);
  });
  it("test builds count real sold pieces as in stock; the real build leaves them sold", () => {
    const sold = list.map((p) => (p.sample ? p : { ...p, status: "sold" as const }));
    expect(withTestStock(sold, false)).toEqual(sold);
    const back = withTestStock(sold, true);
    expect(back.filter((p) => !p.sample).every((p) => p.status === "available")).toBe(true);
    expect(back.filter((p) => p.sample)).toEqual(sold.filter((p) => p.sample));
  });
  it("the first real piece is listed and in stock", () => {
    const real = list.find((p) => p.id === "hoalen-overshirt-blue-m");
    expect(real).toMatchObject({ sample: false, status: "available", labelPhoto: "6-label.webp" });
    expect(real!.defects.every((d) => d.side === "inside")).toBe(true);
  });
});

import { getProduct, oneCardPerGroup, sizesOf } from "@/lib/products";
import { buyerPhotosFor } from "@/lib/buyerPhotos";

describe("one model in several sizes", () => {
  const m = getProduct("hoalen-overshirt-blue-m")!;
  it("lists the sizes smallest first and shares the size M photos", () => {
    expect(sizesOf(m).map((p) => p.size)).toEqual(["S", "M", "L", "XL", "XXL"]);
    expect(getProduct("hoalen-overshirt-blue-xl")!.photosFrom).toBe("hoalen-overshirt-blue-m");
  });
  it("grids show the model once", () => {
    const cards = oneCardPerGroup(allProducts());
    expect(cards.filter((p) => p.group === "hoalen-overshirt-blue")).toHaveLength(1);
  });
  it("buyer photos show on every size of the model, and only real consented ones exist", () => {
    const photo = { piece: "hoalen-overshirt-blue-s", file: "x-1.webp", name: "Asha", date: "2027-01-02", consented: true as const };
    expect(buyerPhotosFor(m, [photo])).toHaveLength(1);
    expect(buyerPhotosFor(getProduct("smp-shirt-sky")!, [photo])).toHaveLength(0);
  });
});

import { ratingsFor, starBreakdown } from "@/components/ProductRatings";

describe("ratings on a product page", () => {
  const m = getProduct("hoalen-overshirt-blue-m")!;
  const r = (pieceId: string | undefined, rating: number) => ({ name: "A", text: "Good shirt, as shown.", date: "2027-01-02", rating, consented: true as const, ...(pieceId ? { pieceId } : {}) });
  it("counts only reviews of this model, never store-wide ones", () => {
    expect(ratingsFor(m, [r(undefined, 5), r("smp-shirt-sky", 4)])).toHaveLength(0);
    expect(ratingsFor(m, [r("hoalen-overshirt-blue-xl", 4.5)])).toHaveLength(1);
  });
  it("puts each rating under its star bar", () => {
    expect(starBreakdown([r("x-1", 5), r("x-1", 4.5), r("x-1", 4)])).toEqual([{ star: 5, n: 1 }, { star: 4, n: 2 }, { star: 3, n: 0 }, { star: 2, n: 0 }, { star: 1, n: 0 }]);
  });
});

import { ProductRatings } from "@/components/ProductRatings";
import { renderToStaticMarkup } from "react-dom/server";

describe("ratings block text", () => {
  it("shows no store-wide rating on a shirt nobody has rated", () => {
    const html = renderToStaticMarkup(ProductRatings({ p: getProduct("hoalen-overshirt-blue-m")! })!);
    expect(html).toContain("No ratings for this shirt yet");
    expect(html).not.toContain("store rating");
  });
});

