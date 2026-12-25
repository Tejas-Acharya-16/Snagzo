import { describe, expect, it } from "vitest";
import { allProducts, withSampleStock } from "@/lib/products";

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
