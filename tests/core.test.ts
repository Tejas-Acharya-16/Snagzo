import { describe, expect, it } from "vitest";
import { GRADES, GRADE_ORDER, inr, offInRange, offShown, priceFor } from "@/lib/pricing";
import { BAG_KEY, BAG_MAX, readBag, sanitizeBag, writeBag } from "@/lib/bag";
import { allProducts, getProduct, offOf, priceOf, ProductSchema } from "@/lib/products";
import { askLink, orderLink, orderMessage, shippingFor, dropAlertLink } from "@/lib/whatsapp";
import { lensPosition } from "@/components/DefectMap";
import { POLICIES } from "@/content/policies";
import { site } from "@/config/site";
import raw from "@/data/products.json";

describe("pricing", () => {
  it("takes the chosen percent off the tag and rounds down to a price ending in 9", () => {
    expect(priceFor(2499, 75)).toBe(619); // 624.75
    expect(priceFor(2499, 80)).toBe(499); // 499.8
    expect(priceFor(2499, 90)).toBe(249); // 249.9
    expect(priceFor(999, 70)).toBe(299); // 299.7
  });
  it("never gives less discount than stated", () => {
    for (const mrp of [399, 599, 999, 1299, 1799, 2499, 3299, 5999]) {
      for (let off = 70; off <= 90; off++) {
        const price = priceFor(mrp, off);
        expect(price % 10).toBe(9);
        expect(offShown(mrp, price)).toBeGreaterThanOrEqual(off);
        expect(price).toBeLessThanOrEqual(mrp * (1 - off / 100));
      }
    }
  });
  it("rejects a bad tag price or percent", () => {
    expect(() => priceFor(0, 75)).toThrow();
    expect(() => priceFor(Number.NaN, 75)).toThrow();
    expect(() => priceFor(999, 100)).toThrow();
  });
  it("keeps the owner's ranges: small 70-80, medium 75-80, large 80-90", () => {
    expect(GRADE_ORDER.map((g) => [GRADES[g].min, GRADES[g].max])).toEqual([[70, 80], [75, 80], [80, 90]]);
    expect(offInRange("small", 69)).toBe(false);
    expect(offInRange("medium", 81)).toBe(false);
    expect(offInRange("large", 85)).toBe(true);
    expect(offInRange("large", 85.5)).toBe(false);
  });
  it("formats rupees the Indian way", () => {
    expect(inr(125000)).toBe("₹1,25,000");
    expect(inr(499)).toBe("₹499");
  });
});

describe("catalogue", () => {
  it("every product passes the schema and has a unique id", () => {
    const ids = new Set<string>();
    for (const p of raw) {
      expect(ProductSchema.safeParse(p).success).toBe(true);
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
    }
  });
  it("flaw labels read short and keep the size", async () => {
    const { flawLabel } = await import("@/components/FlawMarks");
    expect(flawLabel("Small hole about 2 cm on the left knee.")).toBe("Small hole, 2 cm");
    expect(flawLabel("Snag about 4 mm on the outer side of the left cuff.")).toBe("Snag, 4 mm");
    for (const p of allProducts()) for (const d of p.defects) expect(flawLabel(d.note)).toMatch(/\d (mm|cm)$/);
  });
  it("every flaw pin is on its picture and every price follows the grade", () => {
    for (const p of allProducts()) {
      for (const d of p.defects) {
        expect(d.x).toBeGreaterThanOrEqual(0);
        expect(d.x).toBeLessThanOrEqual(100);
        expect(d.image).toBeLessThan(p.images.length);
      }
      if (p.mrp === null || p.off === null) {
        // a set price with no tag price shown (the owner's call, 25 Dec 2026)
        expect(p.price).toBeGreaterThan(0);
        expect(offOf(p)).toBeNull();
        continue;
      }
      expect(priceOf(p)).toBe(priceFor(p.mrp, p.off));
      expect(offInRange(p.grade, p.off)).toBe(true);
      expect(priceOf(p)).toBeLessThan(p.mrp);
    }
  });
  it("rejects a listing with no flaw marked", () => {
    const bad = { ...raw[0], defects: [] };
    expect(ProductSchema.safeParse(bad).success).toBe(false);
  });
  it("rejects a discount outside the grade's range", () => {
    const tagged = raw.find((x) => x.mrp !== null)!;
    expect(ProductSchema.safeParse({ ...tagged, grade: "small", off: 85 }).success).toBe(false);
    expect(ProductSchema.safeParse({ ...tagged, grade: "large", off: 85 }).success).toBe(true);
  });
  it("a set price needs mrp and off empty, and a tag price needs no set price", () => {
    const tagged = raw.find((x) => x.mrp !== null)!;
    expect(ProductSchema.safeParse({ ...tagged, mrp: null, off: null, price: 799 }).success).toBe(true);
    expect(ProductSchema.safeParse({ ...tagged, mrp: null, off: null, price: null }).success).toBe(false);
    expect(ProductSchema.safeParse({ ...tagged, price: 799 }).success).toBe(false);
  });
  it("first photo is a clean front: no flaw is pinned on it for samples", () => {
    for (const p of allProducts().filter((x) => x.sample)) expect(p.defects.every((d) => d.image > 0)).toBe(true);
  });
  it("rejects an id that could break a URL", () => {
    expect(ProductSchema.safeParse({ ...raw[0], id: "../etc" }).success).toBe(false);
  });
  it("360° frames exist, are small, and never replace the clean first photo", async () => {
    const { statSync } = await import("node:fs");
    const { imageUrl } = await import("@/lib/products");
    const spun = allProducts().filter((p) => p.spin);
    expect(spun.length).toBeGreaterThan(0);
    for (const p of spun) {
      expect(p.spin).not.toContain(p.images[0]);
      for (const f of p.spin!) expect(statSync(`public${imageUrl(p, f)}`).size).toBeLessThan(120 * 1024);
    }
    expect(ProductSchema.safeParse({ ...raw[0], spin: ["a.webp", "b.webp"] }).success).toBe(false);
    expect(ProductSchema.safeParse({ ...raw[0], spin: undefined }).success).toBe(true);
  });
});

describe("fixes and flaw scale", () => {
  it("keeps only real, fixable pieces in the stored fix list", async () => {
    const { sanitizeFixes } = await import("@/lib/bag");
    expect(sanitizeFixes(["smp-jeans-indigo", "smp-joggers-black", "smp-tee-ink", "x", 4, null, "smp-jeans-indigo"])).toEqual(["smp-jeans-indigo"]);
    expect(sanitizeFixes("nope")).toEqual([]);
  });
  it("reads flaw sizes and compares them with a ₹5 coin", async () => {
    const { flawMm, compareText } = await import("@/components/FlawScale");
    expect(flawMm("Snag about 4 mm on the cuff.")).toBe(4);
    expect(flawMm("Small hole about 2 cm on the knee.")).toBe(20);
    expect(compareText(4)).toBe("Much smaller than a ₹5 coin");
    expect(compareText(40)).toBe("Bigger than a ₹5 coin")
    expect(compareText(20)).toBe("Smaller than a ₹5 coin");
  });
  it("every sample flaw says where it is on photo 1, and photo 1 has no flaw on it", () => {
    for (const p of allProducts().filter((x) => x.sample && x.images[0]?.startsWith("photos/"))) {
      for (const d of p.defects) {
        expect(d.at).toBeDefined();
        expect(d.image).toBeGreaterThan(0);
      }
    }
  });
});

describe("brands", () => {
  it("makes safe, stable slugs", async () => {
    const { brandSlug } = await import("@/lib/products");
    expect(brandSlug("Levi's")).toBe("levis");
    expect(brandSlug("Allen Solly")).toBe("allen-solly");
    expect(brandSlug("U.S. Polo Assn.")).toBe("us-polo-assn");
  });
});

describe("bag (storage is untrusted)", () => {
  const ok = ["smp-shirt-sky", "smp-jeans-indigo"];
  it("keeps real, available pieces only", () => {
    expect(sanitizeBag([...ok, "nope", 5, null, { a: 1 }, "smp-tee-ink", "smp-old-gone"])).toEqual(ok);
  });
  it("drops duplicates and anything that is not an array", () => {
    expect(sanitizeBag(["smp-shirt-sky", "smp-shirt-sky"])).toEqual(["smp-shirt-sky"]);
    expect(sanitizeBag("smp-shirt-sky")).toEqual([]);
    expect(sanitizeBag(null)).toEqual([]);
    expect(sanitizeBag({ length: 3 })).toEqual([]);
  });
  it("never holds more than the cap", () => {
    expect(sanitizeBag(new Array(50).fill("smp-shirt-sky")).length).toBeLessThanOrEqual(BAG_MAX);
  });
  it("survives corrupt, missing or blocked storage", () => {
    const mem = (v: string | null) => ({ getItem: () => v });
    expect(readBag(mem("{not json"))).toEqual([]);
    expect(readBag(mem(null))).toEqual([]);
    expect(readBag(null)).toEqual([]);
    expect(readBag({ getItem: () => { throw new Error("blocked"); } })).toEqual([]);
    expect(() => writeBag({ setItem: () => { throw new Error("full"); } }, ok)).not.toThrow();
  });
  it("round-trips", () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    writeBag(s, ok);
    expect(store.has(BAG_KEY)).toBe(true);
    expect(readBag(s)).toEqual(ok);
  });
});

describe("WhatsApp links", () => {
  const items = ["smp-shirt-sky", "smp-jeans-indigo"].map((id) => getProduct(id)!);
  it("has no link while no number is set", () => {
    expect(site.whatsapp).toBeNull();
    expect(orderLink(items)).toBeNull();
    expect(dropAlertLink()).toBeNull();
  });
  it("builds the message from catalogue data and the right total", () => {
    const m = orderMessage(items);
    expect(m).toContain("smp-shirt-sky");
    expect(m).toContain("smp-jeans-indigo");
    const total = items.reduce((s, p) => s + priceOf(p), 0) + shippingFor(items.reduce((s, p) => s + priceOf(p), 0));
    expect(m).toContain(inr(total));
  });
  it("encodes the link and refuses a malformed number", () => {
    const mut = site as { whatsapp: string | null };
    const before = mut.whatsapp;
    try {
      mut.whatsapp = "919999999999";
      const l = orderLink(items)!;
      expect(l.startsWith("https://wa.me/919999999999?text=")).toBe(true);
      expect(decodeURIComponent(l.split("text=")[1] ?? "")).toBe(orderMessage(items));
      expect(decodeURIComponent(askLink(items[0]!)!.split("text=")[1] ?? "")).toContain("ref smp-shirt-sky");
      mut.whatsapp = "9199 <script>";
      expect(orderLink(items)).toBeNull();
    } finally {
      mut.whatsapp = before;
    }
  });
  it("charges shipping under the free line and not above it", () => {
    expect(shippingFor(site.shipping.freeAbove - 1)).toBe(site.shipping.flat);
    expect(shippingFor(site.shipping.freeAbove)).toBe(0);
  });
  it("sends no link for an empty bag", () => {
    expect(orderLink([])).toBeNull();
  });
});

describe("flaw lens", () => {
  it("stays inside the picture at the corners and centres in the middle", () => {
    for (const [x, y] of [[0, 0], [100, 100], [0, 100], [100, 0]] as const) {
      const { px, py } = lensPosition(x, y, 1.2);
      expect(px).toBeGreaterThanOrEqual(0); expect(px).toBeLessThanOrEqual(100);
      expect(py).toBeGreaterThanOrEqual(0); expect(py).toBeLessThanOrEqual(100);
    }
    const c = lensPosition(50, 50, 1.2);
    expect(c.px).toBeCloseTo(50, 5);
    expect(c.py).toBeCloseTo(50, 5);
  });
});

describe("policies", () => {
  it("has every page the footer links to, each with content", () => {
    for (const slug of ["shipping", "returns", "privacy", "terms", "grievance"]) {
      const p = POLICIES[slug];
      expect(p).toBeDefined();
      expect(p!.sections.length).toBeGreaterThan(0);
    }
  });
  it("guarantee wording follows the settings and says it is not the brand's warranty", async () => {
    const { GUARANTEE } = await import("@/content/guarantee");
    expect(JSON.stringify(GUARANTEE)).toContain(`${site.guarantee.asShownDays} days`);
    expect(GUARANTEE.fine.join(" ")).toMatch(/not the brand's warranty/);
    expect(site.returns.windowDays).toBeGreaterThanOrEqual(site.guarantee.asShownDays);
  });
  it("states the 48-hour acknowledgement the rules require", () => {
    expect(JSON.stringify(POLICIES.grievance)).toContain("48 hours");
  });
});

import { etaFor, isExpress } from "@/lib/delivery";
describe("delivery time by pincode", () => {
  it("gives Bengaluru the 120-minute promise", () => {
    expect(isExpress("560034")).toBe(true);
    expect(etaFor("560034")?.kind).toBe("express");
    expect(etaFor("560034")?.headline).toContain("120 minutes");
  });
  it("gives the rest of Karnataka the standard time, and nothing outside it", () => {
    expect(etaFor("575001")?.kind).toBe("standard");
    expect(etaFor("110001")?.kind).toBe("none");
    expect(etaFor("56003")).toBeNull();
  });
  it("a fix does not add days; the buyer gets a photo of the fixed piece", () => {
    expect(etaFor("560034", true)?.headline).toBe(etaFor("560034", false)?.headline);
    expect(etaFor("560034", true)?.detail).toContain("photo of the fixed piece");
    expect(etaFor("560034", true)?.detail).not.toContain("working days");
  });
});

import realReviews from "@/data/reviews.json";
import { reviewStats } from "@/components/Reviews";
describe("reviews", () => {
  it("takes half stars as given and refuses other fractions", async () => {
    const base = { name: "A", text: "Long enough review text.", date: "2026-12-19", consented: true as const };
    expect(reviewStats([{ ...base, rating: 5 }, { ...base, rating: 4.5 }, { ...base, rating: 4 }, { ...base, rating: 4.5 }, base])).toEqual({ avg: 4.5, rated: 4, total: 5 });
    const { z } = await import("zod");
    const half = z.number().min(1).max(5).multipleOf(0.5);
    expect(half.safeParse(4.5).success).toBe(true);
    expect(half.safeParse(4.3).success).toBe(false);
  });
  it("averages only the reviews that have stars", () => {
    const base = { city: "Bengaluru", piece: "Jeans", text: "Placeholder text for the test.", date: "2026-12-01", consented: true as const };
    expect(reviewStats([{ ...base, name: "A", rating: 5 }, { ...base, name: "B", rating: 4 }, { ...base, name: "C" }])).toEqual({ avg: 4.5, rated: 2, total: 3 });
    expect(reviewStats([]).avg).toBeNull();
  });
  it("the real review file holds only consented reviews and no placeholder text", () => {
    for (const r of realReviews as { consented?: unknown; text?: string; name?: string }[]) {
      expect(r.consented).toBe(true);
      expect(`${r.name} ${r.text}`).not.toMatch(/placeholder|test buyer|lorem/i);
    }
  });
});
