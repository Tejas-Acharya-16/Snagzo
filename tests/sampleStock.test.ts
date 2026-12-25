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
