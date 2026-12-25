import { describe, expect, it } from "vitest";
import { fewLeft, fewLine, parseFew } from "@/lib/lowStock";
import { cutoffLine } from "@/lib/delivery";
import { allProducts, type Product } from "@/lib/products";

const real = allProducts(false);
const many = real.find((p) => p.stock === "many" && p.status === "available") as Product;
const sample = allProducts(true).find((p) => p.sample) as Product;

describe("real low stock", () => {
  it("shows a number only for a size the owner has counted between 1 and the limit", () => {
    expect(many).toBeDefined();
    expect(fewLeft({ [many.id]: 2 }, real, 3)).toEqual({ [many.id]: 2 });
    expect(fewLeft({ [many.id]: 3 }, real, 3)).toEqual({ [many.id]: 3 });
  });
  it("shows nothing with no count, a big count, or 0 (the owner decides when a size is gone)", () => {
    expect(fewLeft({}, real, 3)).toEqual({});
    expect(fewLeft({ [many.id]: 4 }, real, 3)).toEqual({});
    expect(fewLeft({ [many.id]: 0 }, real, 3)).toEqual({});
    expect(fewLeft({ [many.id]: 1.5 }, real, 3)).toEqual({});
    expect(fewLeft({ [many.id]: "2" }, real, 3)).toEqual({});
  });
  it("never for samples or one-of-a-kind pieces", () => {
    const one = { ...many, id: "x-one", stock: "one" as const };
    expect(fewLeft({ [sample.id]: 1, "x-one": 1 }, [sample, one], 3)).toEqual({});
  });
  it("the browser keeps only small whole numbers", () => {
    expect(parseFew({ a: 2, b: 9, c: "1", d: 0, e: -1 }, 3)).toEqual({ a: 2 });
    expect(parseFew(null, 3)).toEqual({});
    expect(parseFew([1, 2], 3)).toEqual({});
  });
  it("says it plainly", () => {
    expect(fewLine(1, "M")).toBe("Only 1 left in size M.");
  });
});

describe("delivery cut-off", () => {
  it("before 9 pm in India: today; after: tomorrow, whatever the device time zone", () => {
    expect(cutoffLine(new Date("2026-12-25T04:30:00Z"))).toBe("Order before 9 pm and it reaches Bengaluru today."); // 10:00 IST
    expect(cutoffLine(new Date("2026-12-25T15:29:00Z"))).toBe("Order before 9 pm and it reaches Bengaluru today."); // 20:59 IST
    expect(cutoffLine(new Date("2026-12-25T15:30:00Z"))).toBe("Order now and it reaches Bengaluru tomorrow."); // 21:00 IST
  });
});
