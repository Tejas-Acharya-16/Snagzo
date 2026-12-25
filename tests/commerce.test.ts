import { describe, expect, it, vi, beforeEach } from "vitest";
import { createHmac } from "node:crypto";

// This file runs the shop in test mode (ordering open, demo payments), like the e2e "ordering" build.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SNAGZO_TEST = "1";
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
});

import { quoteCart } from "@/lib/cart";
import { AddressSchema, deliverable } from "@/lib/address";
import { getProduct, priceOf, type Product } from "@/lib/products";
import { offers } from "@/config/offers";
import { site } from "@/config/site";
import { verifyPaymentSignature, verifyWebhookSignature } from "@/lib/server/razorpay";
import { MemoryStore } from "@/lib/server/store";
import { confirmPayment, paidByWebhook, placeOrder, publicOrder, quote } from "@/lib/server/orders";
import { ReviewIn, submitReview } from "@/lib/server/reviews";

const P = (id: string) => getProduct(id) as Product;
const ADDR = { name: "Asha Rao", phone: "9876543210", email: "", line1: "12, 4th Cross, Jayanagar", line2: "", city: "Bengaluru", state: "Karnataka" as const, pincode: "560041" };

describe("cart pricing", () => {
  it("adds up tag prices, Snagzo prices and delivery", () => {
    const items = [P("smp-shirt-sky")];
    const q = quoteCart(items);
    expect(q.mrpTotal).toBe(items[0]!.mrp);
    expect(q.itemsTotal).toBe(priceOf(items[0]!));
    expect(q.shipping).toBe(site.shipping.flat);
    expect(q.total).toBe(q.itemsTotal + site.shipping.flat);
    expect(q.nudges.join(" ")).toMatch(/2 more pieces/);
  });
  it("gives the buy-3 offer from the third piece", () => {
    const three = [P("smp-shirt-sky"), P("smp-jeans-indigo"), P("smp-top-blush")];
    const q = quoteCart(three);
    expect(q.multiBuy).toBe(Math.floor((q.itemsTotal * offers.multiBuy.extraPercent) / 100));
    expect(quoteCart(three.slice(0, 2)).multiBuy).toBe(0);
  });
  it("applies a coupon only above its minimum and only on a first order", () => {
    const small = quoteCart([P("smp-tee-grey")], { code: "welcome100" });
    expect(small.codeDiscount).toBe(0);
    expect(small.codeError).toMatch(/needs a cart/);
    const big = [P("smp-shirt-sky"), P("smp-jeans-indigo"), P("smp-dress-navy")];
    expect(quoteCart(big, { code: "WELCOME100", ctx: { firstOrder: true } }).codeDiscount).toBe(100);
    expect(quoteCart(big, { code: "WELCOME100", ctx: { firstOrder: false } }).codeError).toMatch(/first order/);
  });
  it("caps percent coupons and rejects unknown codes", () => {
    const big = [P("smp-shirt-sky"), P("smp-jeans-indigo"), P("smp-dress-navy"), P("smp-joggers-black")];
    const q = quoteCart(big, { code: "SNAG5" });
    expect(q.codeDiscount).toBeLessThanOrEqual(150);
    expect(quoteCart(big, { code: "FREE1000" }).codeError).toMatch(/not valid/);
  });
  it("adds the cash-on-delivery fee only for COD", () => {
    const items = [P("smp-jeans-indigo")];
    expect(quoteCart(items, { payment: "cod" }).codFee).toBe(site.codFee);
    expect(quoteCart(items, { payment: "prepaid" }).codFee).toBe(0);
  });
  it("adds a fix fee only for chosen pieces that can be fixed, and offers never discount it", () => {
    const items = [P("smp-jeans-indigo"), P("smp-joggers-black"), P("smp-top-blush")];
    const q = quoteCart(items, { fixes: ["smp-jeans-indigo", "smp-joggers-black", "smp-shirt-sky"] });
    expect(q.fixTotal).toBe(149); // darn on the jeans; joggers cannot be fixed; shirt is not in the bag
    expect(q.fixCount).toBe(1);
    const without = quoteCart(items);
    expect(q.total - without.total).toBe(149);
    expect(q.multiBuy).toBe(without.multiBuy);
  });
  it("never makes an order free", () => {
    const q = quoteCart([P("smp-tee-grey"), P("smp-shirt-sky")], { code: "R-ABCDEF", ctx: { referralValid: true, firstOrder: true } });
    expect(q.total).toBeGreaterThan(0);
  });
});

describe("address", () => {
  it("accepts a normal Indian address", () => {
    expect(AddressSchema.safeParse(ADDR).success).toBe(true);
  });
  it("rejects bad phone numbers, pincodes, states and markup", () => {
    expect(AddressSchema.safeParse({ ...ADDR, phone: "12345" }).success).toBe(false);
    expect(AddressSchema.safeParse({ ...ADDR, phone: "5876543210" }).success).toBe(false);
    expect(AddressSchema.safeParse({ ...ADDR, pincode: "060041" }).success).toBe(false);
    expect(AddressSchema.safeParse({ ...ADDR, state: "Narnia" }).success).toBe(false);
    expect(AddressSchema.safeParse({ ...ADDR, name: "<script>alert(1)</script>" }).success).toBe(false);
  });
  it("delivers only to Karnataka while that setting is on", () => {
    expect(deliverable("560041")).toBe(site.shipping.onlyKarnataka ? true : true);
    expect(deliverable("110001")).toBe(!site.shipping.onlyKarnataka);
  });
});

describe("Razorpay signatures", () => {
  const secret = "test_secret_value";
  it("accepts the right payment signature and refuses a forged one", () => {
    const sig = createHmac("sha256", secret).update("order_123|pay_456").digest("hex");
    expect(verifyPaymentSignature("order_123", "pay_456", sig, secret)).toBe(true);
    expect(verifyPaymentSignature("order_999", "pay_456", sig, secret)).toBe(false);
    expect(verifyPaymentSignature("order_123", "pay_456", "deadbeef", secret)).toBe(false);
    expect(verifyPaymentSignature("order_123", "pay_456", sig, "")).toBe(false);
  });
  it("checks webhook bodies byte for byte", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    const sig = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig, secret)).toBe(false);
  });
});

describe("orders (memory store, demo payments)", () => {
  let store: MemoryStore;
  beforeEach(() => { store = new MemoryStore(); });

  it("quotes from the server's own prices and flags taken pieces", async () => {
    const r = await quote(store, { ids: ["smp-shirt-sky"], code: "", payment: "prepaid" });
    expect(r.ok && r.quote.itemsTotal).toBe(priceOf(P("smp-shirt-sky")));
    expect(r.ok && r.methods.demo).toBe(true);
  });

  it("refuses sold, reserved and unknown pieces", async () => {
    const r = await placeOrder(store, { ids: ["smp-tee-ink"], code: "", payment: "prepaid", address: ADDR });
    expect(r.ok).toBe(false);
    const u = await placeOrder(store, { ids: ["does-not-exist"], code: "", payment: "prepaid", address: ADDR });
    expect(u.ok).toBe(false);
  });

  it("two buyers, one piece: the second is told it is taken", async () => {
    const a = await placeOrder(store, { ids: ["smp-shirt-sky"], code: "", payment: "prepaid", address: ADDR });
    const b = await placeOrder(store, { ids: ["smp-shirt-sky"], code: "", payment: "prepaid", address: { ...ADDR, phone: "9123456789" } });
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.unavailable).toEqual(["smp-shirt-sky"]);
  });

  it("a size the owner has many of sells again and again, and never shows as sold out", async () => {
    const id = "hoalen-overshirt-blue-m";
    expect(P(id).stock).toBe("many");
    const a = await placeOrder(store, { ids: [id], code: "", payment: "prepaid", address: ADDR });
    const b = await placeOrder(store, { ids: [id], code: "", payment: "cod", address: { ...ADDR, phone: "9123456789" } });
    const c = await placeOrder(store, { ids: [id], code: "", payment: "cod", address: { ...ADDR, phone: "9123456780" } });
    expect([a.ok, b.ok, c.ok]).toEqual([true, true, true]);
    if (!a.ok || !b.ok || !c.ok) return;
    expect((await confirmPayment(store, { orderId: a.orderId, demo: true })).ok).toBe(true);
    expect((await store.getOrder(a.orderId))?.status).toBe("paid");
    expect((await store.getOrder(c.orderId))?.status).toBe("cod_placed");
    expect((await store.getOrder(a.orderId))?.items[0]?.stock).toBe("many");
    expect(await store.unavailable()).not.toContain(id);
  });

  it("one open cash-on-delivery order per phone; paying online is never limited", async () => {
    const id = "hoalen-overshirt-blue-xl";
    const addr = { ...ADDR, phone: "9555500001" };
    const first = await placeOrder(store, { ids: [id], code: "", payment: "cod", address: addr });
    const second = await placeOrder(store, { ids: [id], code: "", payment: "cod", address: addr });
    const online = await placeOrder(store, { ids: [id], code: "", payment: "prepaid", address: addr });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error).toMatch(/already have a cash-on-delivery order/);
    expect(online.ok).toBe(true);
  });

  it("in a basket with a many-stock size, a single piece still sells once", async () => {
    const ids = ["hoalen-overshirt-blue-l", "smp-shirt-sky"];
    const a = await placeOrder(store, { ids, code: "", payment: "cod", address: ADDR });
    const b = await placeOrder(store, { ids, code: "", payment: "cod", address: { ...ADDR, phone: "9123456789" } });
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.unavailable).toEqual(["smp-shirt-sky"]);
  });

  it("a hold expires after 15 minutes if nobody pays", async () => {
    let t = Date.now();
    store.now = () => t;
    await placeOrder(store, { ids: ["smp-shirt-sky"], code: "", payment: "prepaid", address: ADDR });
    t += 16 * 60_000;
    const b = await placeOrder(store, { ids: ["smp-shirt-sky"], code: "", payment: "prepaid", address: { ...ADDR, phone: "9123456789" } });
    expect(b.ok).toBe(true);
  });

  it("demo payment marks the order paid, the piece sold, and gives a referral code", async () => {
    const r = await placeOrder(store, { ids: ["smp-jeans-indigo"], code: "", payment: "prepaid", address: ADDR });
    expect(r.ok && r.next).toBe("demo");
    if (!r.ok) return;
    expect((await confirmPayment(store, { orderId: r.orderId, demo: true })).ok).toBe(true);
    const o = await publicOrder(store, r.orderId);
    expect(o?.status).toBe("paid");
    expect(o?.referral).toMatch(/^R-[A-Z2-9]{6}$/);
    expect(JSON.stringify(o)).not.toContain(ADDR.phone);
    expect(JSON.stringify(o)).not.toContain(ADDR.line1);
    expect(await store.unavailable()).toContain("smp-jeans-indigo");
  });

  it("a forged signature does not pay an order", async () => {
    const r = await placeOrder(store, { ids: ["smp-top-blush"], code: "", payment: "prepaid", address: ADDR });
    if (!r.ok) throw new Error("place failed");
    const o = (await store.getOrder(r.orderId))!;
    o.razorpayOrderId = "order_fake";
    await store.createOrder(o);
    const v = await confirmPayment(store, { orderId: r.orderId, razorpay_payment_id: "pay_x", razorpay_signature: "00".repeat(32) });
    expect(v.ok).toBe(false);
    expect((await store.getOrder(r.orderId))?.status).toBe("pending_payment");
  });

  it("the webhook and the browser can both report a payment: counted once", async () => {
    const r = await placeOrder(store, { ids: ["smp-joggers-black"], code: "", payment: "prepaid", address: ADDR });
    if (!r.ok) throw new Error("place failed");
    const o = (await store.getOrder(r.orderId))!;
    o.razorpayOrderId = "order_abc";
    await store.createOrder(o);
    expect(await paidByWebhook(store, "order_abc", "pay_1")).toBe("ok");
    expect(await paidByWebhook(store, "order_abc", "pay_1")).toBe("already");
  });

  it("WELCOME100 works once per phone number", async () => {
    const ids = ["smp-shirt-sky", "smp-jeans-indigo", "smp-dress-navy"];
    const first = await placeOrder(store, { ids, code: "WELCOME100", payment: "cod", address: ADDR });
    expect(first.ok).toBe(true);
    const again = await placeOrder(store, { ids: ["smp-joggers-black", "smp-jeans-ice", "smp-top-blush"], code: "WELCOME100", payment: "cod", address: ADDR });
    expect(again.ok).toBe(false);
  });

  it("referral: a friend's code works, your own does not", async () => {
    const owner = await store.referralCodeFor("9000000001");
    const ids = ["smp-shirt-sky", "smp-jeans-indigo"];
    const own = await placeOrder(store, { ids, code: owner, payment: "cod", address: { ...ADDR, phone: "9000000001" } });
    expect(own.ok).toBe(false);
    const friend = await placeOrder(store, { ids, code: owner, payment: "cod", address: ADDR });
    expect(friend.ok).toBe(true);
    if (friend.ok) expect(store.referralUses.get(friend.orderId)?.code).toBe(owner);
  });

  it("stores the chosen fix on the order, priced by the server", async () => {
    const r = await placeOrder(store, { ids: ["smp-dress-navy", "smp-joggers-black"], code: "", fixes: ["smp-dress-navy", "smp-joggers-black"], payment: "cod", address: ADDR });
    if (!r.ok) throw new Error(r.error);
    const o = (await store.getOrder(r.orderId))!;
    const dress = o.items.find((i) => i.id === "smp-dress-navy")!;
    expect(dress.fix?.price).toBe(49);
    expect(o.items.find((i) => i.id === "smp-joggers-black")!.fix).toBeNull();
    expect(o.quote.fixTotal).toBe(49);
  });

  it("refuses a pincode outside the delivery area", async () => {
    if (!site.shipping.onlyKarnataka) return;
    const r = await placeOrder(store, { ids: ["smp-shirt-sky"], code: "", payment: "cod", address: { ...ADDR, pincode: "110001", state: "Delhi" } });
    expect(r.ok).toBe(false);
  });
});

describe("two buyers, one piece (late payment)", () => {
  const later = { ...ADDR, phone: "9123456780", name: "Ravi Kumar" };
  async function twoBuyers() {
    const store = new MemoryStore();
    const a = await placeOrder(store, { ids: ["smp-jeans-indigo-34"], code: "", payment: "prepaid", address: ADDR });
    if (!a.ok) throw new Error("A could not order");
    // A's 15 minutes run out while A is still on the UPI app; B takes the piece.
    store.now = () => Date.now() + 16 * 60_000;
    const b = await placeOrder(store, { ids: ["smp-jeans-indigo-34"], code: "", payment: "prepaid", address: later });
    if (!b.ok) throw new Error("B could not order");
    store.now = () => Date.now();
    return { store, a: a.orderId, b: b.orderId };
  }

  it("gives the piece to the first payment and flags the second for a refund", async () => {
    const { store, a, b } = await twoBuyers();
    expect(await store.markPaid(a, "pay_A")).toBe("ok");
    expect(await store.markPaid(b, "pay_B")).toBe("conflict");
    expect((await store.getOrder(b))?.status).toBe("needs_refund");
    expect((await store.getOrder(b))?.paymentId).toBe("pay_B");
    expect(store.sold.get("smp-jeans-indigo-34")).toBe(a);
  });

  it("is safe to receive the same payment twice", async () => {
    const { store, a, b } = await twoBuyers();
    await store.markPaid(a, "pay_A");
    await store.markPaid(b, "pay_B");
    expect(await store.markPaid(b, "pay_B")).toBe("conflict");
    expect(await store.markPaid(a, "pay_A")).toBe("already");
  });

  it("tells the second buyer plainly and never says the order is confirmed", async () => {
    const { store, a, b } = await twoBuyers();
    await store.markPaid(a, "pay_A");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await confirmPayment(store, { orderId: b, demo: true });
    err.mockRestore();
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(409); expect(r.error).toMatch(/refunded/); }
    const again = await confirmPayment(store, { orderId: b, demo: true });
    expect(again.ok).toBe(false);
  });

  it("the webhook reports a conflict instead of confirming", async () => {
    const { store, a, b } = await twoBuyers();
    await store.markPaid(a, "pay_A");
    const o = await store.getOrder(b);
    if (o) { o.razorpayOrderId = "order_B"; store.orders.set(b, o); }
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await paidByWebhook(store, "order_B", "pay_B")).toBe("conflict");
    err.mockRestore();
  });

  it("a second cash-on-delivery order for a sold piece is cancelled, not placed", async () => {
    const store = new MemoryStore();
    const first = await placeOrder(store, { ids: ["smp-top-blush"], code: "", payment: "cod", address: ADDR });
    expect(first.ok).toBe(true);
    const second = await placeOrder(store, { ids: ["smp-top-blush"], code: "", payment: "cod", address: later });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.status).toBe(409);
  });
});

describe("reviews after buying", () => {
  const review = (orderId: string, over: Record<string, unknown> = {}) =>
    ReviewIn.parse({ orderId, phoneLast4: "3210", pieceId: "smp-bomber-black", name: "Asha", rating: 5, text: "Fits well and the flaw is tiny.", consent: true, ...over });

  it("only the buyer of a confirmed order can review, once per piece, and it waits for approval", async () => {
    const store = new MemoryStore();
    const placed = await placeOrder(store, { ids: ["smp-bomber-black"], code: "", payment: "cod", address: ADDR });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    const id = placed.orderId;
    expect(await submitReview(store, review(id, { phoneLast4: "0000" }))).toMatchObject({ ok: false, status: 404 });
    expect(await submitReview(store, review(id, { pieceId: "smp-shirt-sky" }))).toMatchObject({ ok: false, status: 400 });
    expect(await submitReview(store, review(id))).toEqual({ ok: true });
    expect(await submitReview(store, review(id))).toMatchObject({ ok: false, status: 409 });
    const saved = [...store.reviews.values()];
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ orderId: id, piece: "Zara Oversized bomber jacket, black", name: "Asha", rating: 5 });
  });

  it("an unpaid order cannot be reviewed", async () => {
    const store = new MemoryStore();
    const placed = await placeOrder(store, { ids: ["smp-overshirt-olive"], code: "", payment: "prepaid", address: ADDR });
    if (!placed.ok) throw new Error("order failed");
    expect(await submitReview(store, review(placed.orderId, { pieceId: "smp-overshirt-olive" }))).toMatchObject({ ok: false, status: 409 });
  });

  it("refuses an unticked consent box, links and empty ratings", () => {
    const base = { orderId: "SZABCDEFGH12", phoneLast4: "3210", pieceId: "smp-bomber-black", name: "Asha", rating: 4, text: "Good fabric, honest flaw.", consent: true };
    expect(ReviewIn.safeParse(base).success).toBe(true);
    expect(ReviewIn.safeParse({ ...base, consent: false }).success).toBe(false);
    expect(ReviewIn.safeParse({ ...base, text: "Great, see www.example.com for more" }).success).toBe(false);
    expect(ReviewIn.safeParse({ ...base, rating: 0 }).success).toBe(false);
    expect(ReviewIn.safeParse({ ...base, rating: 4.5 }).success).toBe(false);
  });
});

describe("New Year offer", () => {
  it("works until 5 Jan (India time) and is refused after", async () => {
    const { findCoupon, liveCoupons } = await import("@/config/offers");
    expect(findCoupon("newyear27", new Date("2026-12-31T20:00:00+05:30"))?.code).toBe("NEWYEAR27");
    expect(findCoupon("NEWYEAR27", new Date("2027-01-05T23:30:00+05:30"))).toBeDefined();
    expect(findCoupon("NEWYEAR27", new Date("2027-01-06T00:00:01+05:30"))).toBeUndefined();
    expect(liveCoupons(new Date("2027-01-10T10:00:00+05:30")).map((c) => c.code)).not.toContain("NEWYEAR27");
  });
  it("takes 10% off a bag above ₹1,499, never more than ₹300", async () => {
    const { findCoupon } = await import("@/config/offers");
    const c = findCoupon("NEWYEAR27", new Date("2026-12-25T12:00:00+05:30"))!;
    expect(c.kind).toBe("percent");
    expect(c.value).toBe(10);
    expect(c.maxDiscount).toBe(300);
    expect(c.minSubtotal).toBe(1499);
  });
});
