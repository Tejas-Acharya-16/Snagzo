import { describe, expect, it } from "vitest";
import { offerProgress, progressLine } from "@/lib/offerProgress";
import { allProducts, priceOf } from "@/lib/products";
import { offers } from "@/config/offers";

const open = allProducts(true).filter((p) => p.status === "available");

describe("New Year offer progress bar", () => {
  it("shows nothing for an empty bag", () => {
    expect(offerProgress([], { minSubtotal: 1499 })).toBeNull();
  });
  it("counts the bag the way the server does, after the multi-buy offer", () => {
    const one = open[0]!;
    const p = offerProgress([one], { minSubtotal: 1_000_000 })!;
    expect(p.value).toBe(priceOf(one));
    expect(p.more).toBe(1_000_000 - priceOf(one));
    expect(p.unlocked).toBe(false);
    const three = open.slice(0, offers.multiBuy.minItems);
    const sum = three.reduce((s, x) => s + priceOf(x), 0);
    expect(offerProgress(three, { minSubtotal: 1_000_000 })!.value).toBeLessThan(sum);
  });
  it("unlocks at the minimum and never goes past full", () => {
    const p = offerProgress([open[0]!], { minSubtotal: 1 })!;
    expect(p).toMatchObject({ unlocked: true, more: 0, share: 1 });
    expect(progressLine(p, "NEWYEAR27", "extra 10% off")).toBe("Unlocked: use NEWYEAR27 for extra 10% off");
  });
  it("says how much is left in rupees", () => {
    const p = { value: 500, target: 1499, more: 999, share: 0.33, unlocked: false };
    expect(progressLine(p, "NEWYEAR27", "extra 10% off")).toBe("Add ₹999 more to get extra 10% off");
  });
});
