import { describe, expect, it } from "vitest";
import { sizeLabel, sizeNumber, sizeSpoken } from "@/lib/sizeNumber";
import { getProduct } from "@/lib/products";

describe("number sizes beside letter sizes", () => {
  const shirt = { category: "shirt", fit: "men" };
  it("gives the usual Indian chest number for men's tops, S to XXXL", () => {
    expect(["S", "M", "L", "XL", "XXL", "XXXL"].map((s) => sizeNumber(s, shirt))).toEqual([38, 40, 42, 44, 46, 48]);
    expect(sizeNumber("3XL", shirt)).toBe(48);
    expect(sizeLabel("m", shirt)).toBe("m · 40");
  });
  it("uses women's and waist numbers where they apply", () => {
    expect(sizeNumber("M", { category: "top", fit: "women" })).toBe(36);
    expect(sizeNumber("M", { category: "joggers", fit: "men" })).toBe(30);
    expect(sizeNumber("M", { category: "jeans", fit: "women" })).toBe(28);
  });
  it("leaves number sizes and odd sizes alone", () => {
    expect(sizeLabel("32", { category: "jeans", fit: "men" })).toBe("32");
    expect(sizeLabel("7-8Y", shirt)).toBe("7-8Y");
    expect(sizeSpoken("32")).toBe("32");
  });
  it("labels the live Hoalen sizes", () => {
    const p = getProduct("hoalen-overshirt-blue-m")!;
    expect(sizeLabel(p.size, p)).toBe("M · 40");
    expect(sizeSpoken("XXL", p)).toBe("XXL (46)");
  });
});
