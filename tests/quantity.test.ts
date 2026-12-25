import { describe, expect, it, vi } from "vitest";

// test mode like the e2e "ordering" build: ordering open, demo payments, memory store
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SNAGZO_TEST = "1";
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  delete process.env.SUPABASE_URL;
});

import { sanitizeBag } from "@/lib/bag";
import { groupIds, maxQty } from "@/lib/qty";
import { quoteCart } from "@/lib/cart";
import { getProduct, priceOf, type Product } from "@/lib/products";
import { offers } from "@/config/offers";
import { site } from "@/config/site";
import { MemoryStore } from "@/lib/server/store";
import { placeOrder, resolveItems } from "@/lib/server/orders";

const MANY = "hoalen-overshirt-blue-m";
const ONE = "smp-shirt-sky";
const P = (id: string) => getProduct(id) as Product;
const ADDR = { name: "Asha Rao", phone: "9876543210", email: "", line1: "12, 4th Cross, Jayanagar", line2: "", city: "Bengaluru", state: "Karnataka" as const, pincode: "560041" };

describe("quantity of one size", () => {
  it("only sizes the owner has several of go above 1, up to the limit and his count", () => {
    expect(P(MANY).stock).toBe("many");
    expect(maxQty(P(ONE))).toBe(1);
    expect(maxQty(P(MANY))).toBe(site.maxPerSize);
    expect(maxQty(P(MANY), 2)).toBe(2);
    expect(maxQty(P(MANY), 0)).toBe(site.maxPerSize); // 0 is not a count to trust: the owner decides when a size is gone
  });
  it("the bag keeps repeats of a many size up to the limit, and a one-of-a-kind piece once", () => {
    const raw = [MANY, MANY, ONE, ONE, ...Array(8).fill(MANY)];
    const bag = sanitizeBag(raw);
    expect(bag.filter((x) => x === MANY)).toHaveLength(site.maxPerSize);
    expect(bag.filter((x) => x === ONE)).toHaveLength(1);
    expect(groupIds(bag)).toEqual([{ id: MANY, qty: site.maxPerSize }, { id: ONE, qty: 1 }]);
  });
  it("three of the same size count as three pieces for Buy any 3", () => {
    const q = quoteCart([P(MANY), P(MANY), P(MANY)]);
    expect(q.count).toBe(3);
    expect(q.itemsTotal).toBe(priceOf(P(MANY)) * 3);
    expect(q.multiBuy).toBe(Math.floor((priceOf(P(MANY)) * 3 * offers.multiBuy.extraPercent) / 100));
  });
  it("a fix is charged once per piece", () => {
    const q = quoteCart([P(MANY), P(MANY)], { fixes: [MANY] });
    expect(q.fixCount).toBe(2);
  });
  it("the server caps a size at the limit and at the owner's count", () => {
    expect(resolveItems([MANY, MANY]).ok).toBe(true);
    const over = resolveItems(Array(site.maxPerSize + 1).fill(MANY));
    expect(over.ok).toBe(false);
    const counted = resolveItems([MANY, MANY, MANY], { [MANY]: 2 });
    expect(counted.ok).toBe(false);
    if (!counted.ok) expect(counted.error).toContain("Only 2");
    const one = resolveItems([ONE, ONE]);
    expect(one.ok && one.items).toHaveLength(1);
  });
  it("an order of two of one size charges for both, COD fee once", async () => {
    const store = new MemoryStore();
    const r = await placeOrder(store, { ids: [MANY, MANY], code: "", payment: "cod", address: ADDR });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const o = await store.getOrder(r.orderId);
    expect(o?.items.map((i) => i.id)).toEqual([MANY, MANY]);
    expect(o?.quote.total).toBe(priceOf(P(MANY)) * 2 + site.codFee);
  });
});

describe("refer and earn", () => {
  it("is ₹150 for the friend and ₹150 for the person who shared", () => {
    expect(offers.referral.friendDiscount).toBe(150);
    expect(offers.referral.referrerReward).toBe(150);
    const q = quoteCart([P(MANY)], { code: "R-ABCD23", ctx: { firstOrder: true, referralValid: true } });
    expect(q.codeDiscount).toBe(150);
    expect(q.total).toBe(priceOf(P(MANY)) - 150);
  });
});
