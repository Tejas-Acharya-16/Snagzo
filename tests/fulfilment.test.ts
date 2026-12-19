import { describe, expect, it, vi } from "vitest";

// Test mode: ordering open, demo payments, the in-memory store.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SNAGZO_TEST = "1";
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

import { verifyChain } from "@/lib/events/chain";
import { EventMessage, toMessage } from "@/lib/events/types";
import { MemoryStore } from "@/lib/server/store";
import { confirmPayment, paidByWebhook, placeOrder, publicOrder } from "@/lib/server/orders";
import { trackOrder } from "@/lib/support/orderLookup";

const ADDR = { name: "Asha Rao", phone: "9876543210", email: "", line1: "12, 4th Cross, Jayanagar", line2: "", city: "Bengaluru", state: "Karnataka" as const, pincode: "560041" };

async function paidOrder(store: MemoryStore, piece = "smp-jeans-indigo") {
  const r = await placeOrder(store, { ids: [piece], code: "", payment: "prepaid", address: ADDR });
  if (!r.ok) throw new Error("order failed");
  await confirmPayment(store, { orderId: r.orderId, demo: true });
  return r.orderId;
}

// What the Java back office does to an order after payment (see ops-service FulfilmentService).
describe("orders after the back office takes over", () => {
  it("records packing, shipping and delivery as chained events the storefront's schema accepts", async () => {
    const store = new MemoryStore();
    const id = await paidOrder(store);
    expect(store.advance(id, "paid", "packed")).toBe(true);
    expect(store.advance(id, "paid", "packed")).toBe(false); // compare-and-set: the second press changes nothing
    store.advance(id, "packed", "shipped", { courier: "Shadowfax", trackingNumber: "SFX-12345" });
    store.advance(id, "shipped", "delivered");
    const mine = store.events.filter((e) => e.order_id === id);
    expect(mine.map((e) => e.type)).toEqual(["order.created", "order.paid", "order.packed", "order.shipped", "order.delivered"]);
    expect(verifyChain(mine)).toEqual({ ok: true, events: 5 });
    for (const e of mine) {
      expect(EventMessage.safeParse(toMessage(e)).success).toBe(true);
    }
  });

  it("answers 'already' to a retried payment webhook once the order is packed, instead of raising a refund", async () => {
    const store = new MemoryStore();
    const id = await paidOrder(store);
    store.advance(id, "paid", "packed");
    const o = await store.getOrder(id);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await paidByWebhook(store, o!.razorpayOrderId ?? "", "demo_" + id)).not.toBe("conflict");
    expect(await store.markPaid(id, "demo_" + id)).toBe("already");
    expect(await confirmPayment(store, { orderId: id, demo: true })).toEqual({ ok: true });
    expect(errors).not.toHaveBeenCalled();
    expect((await store.getOrder(id))!.status).toBe("packed");
  });

  it("still counts a delivered order as a purchase, so a repeat buyer cannot use a first-order referral again", async () => {
    const store = new MemoryStore();
    const id = await paidOrder(store);
    store.advance(id, "paid", "packed");
    store.advance(id, "packed", "shipped");
    store.advance(id, "shipped", "delivered");
    expect(await store.paidOrdersForPhone(ADDR.phone)).toBe(1);
  });

  it("shows the buyer the courier and tracking number once shipped, and plain words for every new step", async () => {
    const store = new MemoryStore();
    const id = await paidOrder(store);
    store.advance(id, "paid", "packed");
    expect((await publicOrder(store, id))?.shipment).toBeNull();
    store.advance(id, "packed", "shipped", { courier: "Porter", trackingNumber: "PTR-9988" });
    const pub = await publicOrder(store, id);
    expect(pub?.shipment).toEqual({ courier: "Porter", trackingNumber: "PTR-9988" });
    expect(pub?.referral).toEqual(expect.any(String));
    const found = await trackOrder(store, id, ADDR.phone);
    expect(found).toMatchObject({ found: true, status: "shipped", statusLabel: "On the way" });
  });
});
