import { describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { templatePayload, toWaNumber, validSignature, waReady, makeSender } from "@/lib/whatsapp/cloud";
import { buyerWhatsApp, cartReminders, handleCodReply, messageFor, type WaStore } from "@/lib/whatsapp/buyer";
import { TEMPLATES } from "@/lib/whatsapp/templates";
import type { Order } from "@/lib/server/store";
import type { EventMessage } from "@/lib/events/types";

const order = (over: Partial<Order> = {}): Order => ({
  id: "SZTEST1", createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(), status: "cod_placed", payment: "cod",
  items: [{ id: "hoalen-overshirt-blue-m", brand: "Hoalen", title: "Flannel overshirt", size: "M", price: 799, image: "", fix: null }],
  quote: { total: 848 } as Order["quote"],
  address: { name: "Asha Rao", phone: "9876543210", email: "", line1: "12 Main Road", line2: "", city: "Bengaluru", state: "Karnataka", pincode: "560057" },
  phone: "9876543210", razorpayOrderId: null, paymentId: null, referralCode: null, waUpdates: true, ...over,
});

function fakeDb(orders: Order[]): WaStore & { claimed: Set<string> } {
  const claimed = new Set<string>();
  return {
    claimed,
    getOrder: async (id) => orders.find((o) => o.id === id) ?? null,
    shipmentFor: async () => ({ courier: "Shiprocket", trackingNumber: "SR123" }),
    waClaim: async (id, kind) => { const k = `${id}:${kind}`; if (claimed.has(k)) return false; claimed.add(k); return true; },
    waCartCandidates: async () => orders.filter((o) => o.payment === "prepaid").map((o) => o.id),
    paidOrdersForPhone: async () => 0,
  };
}

const event = (type: EventMessage["type"], orderId = "SZTEST1") =>
  ({ v: 1, id: 1, orderId, seq: 1, type, status: "x", data: { payment: "cod", total: 848, pieces: [] }, createdAt: "", hash: "0".repeat(64) }) as EventMessage;

describe("whatsapp cloud client", () => {
  it("is off unless the switch and both keys are set", () => {
    expect(waReady({})).toBe(false);
    expect(waReady({ WHATSAPP_ON: "1", WHATSAPP_TOKEN: "t" })).toBe(false);
    expect(waReady({ WHATSAPP_ON: "0", WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_ID: "123456789" })).toBe(false);
    expect(waReady({ WHATSAPP_ON: "1", WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_ID: "123456789" })).toBe(true);
    expect(makeSender({})).toBeNull();
  });

  it("only sends to Indian mobile numbers", () => {
    expect(toWaNumber("9876543210")).toBe("919876543210");
    expect(toWaNumber("+91 98765 43210")).toBe("919876543210");
    expect(toWaNumber("12345")).toBeNull();
    expect(toWaNumber("5876543210")).toBeNull();
  });

  it("builds the template body Meta expects, with buttons in order", () => {
    const p = templatePayload({ to: "919876543210", name: "snagzo_cod_confirm", body: ["Asha", "SZ1", "line\nbreak"], quickReplies: ["a", "b"] });
    expect(p.template.name).toBe("snagzo_cod_confirm");
    expect(p.template.components[0]).toEqual({ type: "body", parameters: [{ type: "text", text: "Asha" }, { type: "text", text: "SZ1" }, { type: "text", text: "line break" }] });
    expect(p.template.components.slice(1)).toEqual([
      { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: "a" }] },
      { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: "b" }] },
    ]);
  });

  it("checks Meta's webhook signature", () => {
    const body = '{"x":1}';
    const sig = "sha256=" + createHmac("sha256", "secret").update(body).digest("hex");
    expect(validSignature(body, sig, "secret")).toBe(true);
    expect(validSignature(body + " ", sig, "secret")).toBe(false);
    expect(validSignature(body, sig, undefined)).toBe(false);
    expect(validSignature(body, "sha256=zz", "secret")).toBe(false);
  });

  it("posts to the phone number id with the token", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const send = makeSender({ WHATSAPP_ON: "1", WHATSAPP_TOKEN: "tok", WHATSAPP_PHONE_ID: "1234567" }, f as unknown as typeof fetch)!;
    await send({ to: "919876543210", name: "snagzo_order_packed", body: ["Asha", "SZ1"] });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/1234567\/messages$/);
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });
});

describe("buyer messages", () => {
  it("never messages a buyer who did not tick the box", () => {
    expect(messageFor("packed", order({ waUpdates: false }), null)).toBeNull();
    expect(messageFor("packed", order({ waUpdates: undefined }), null)).toBeNull();
  });

  it("asks a COD buyer to confirm, with buttons that carry the order id", () => {
    const m = messageFor("cod_confirm", order(), null)!;
    expect(m.name).toBe(TEMPLATES.codConfirm.name);
    expect(m.body).toEqual(["Asha", "SZTEST1", "Hoalen Flannel overshirt, ₹848"]);
    expect(m.quickReplies).toEqual(["cod_confirm:SZTEST1", "cod_cancel:SZTEST1"]);
    expect(messageFor("cod_confirm", order({ payment: "prepaid" }), null)).toBeNull();
  });

  it("only says shipped once there is a tracking number", () => {
    expect(messageFor("shipped", order(), null)).toBeNull();
    expect(messageFor("shipped", order(), { courier: "Shiprocket", trackingNumber: "SR1" })!.body).toEqual(["Asha", "SZTEST1", "Shiprocket", "SR1"]);
  });

  it("sends each message once, even when the queue delivers the event twice", async () => {
    const send = vi.fn(async () => {});
    const db = fakeDb([order()]);
    const h = buyerWhatsApp(send, db);
    expect(h.wants(event("order.cod_placed"))).toBe(true);
    expect(h.wants(event("order.created"))).toBe(false);
    await h.run(event("order.cod_placed"));
    await h.run(event("order.cod_placed"));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("reminds an unpaid online order once, and never a COD order", async () => {
    const send = vi.fn(async () => {});
    const db = fakeDb([order({ id: "SZP1", payment: "prepaid", status: "pending_payment" }), order({ id: "SZC1" })]);
    expect(await cartReminders(send, db)).toBe(1);
    expect(await cartReminders(send, db)).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("skips the reminder when the buyer already ordered", async () => {
    const send = vi.fn(async () => {});
    const db = { ...fakeDb([order({ id: "SZP1", payment: "prepaid", status: "failed" })]), paidOrdersForPhone: async () => 1 };
    expect(await cartReminders(send, db)).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("counts a Confirm/Cancel tap only from the order's own phone, once", async () => {
    const db = fakeDb([order()]);
    expect(await handleCodReply(db, "919999999999", "cod_confirm:SZTEST1")).toBeNull();
    expect(await handleCodReply(db, "919876543210", "nonsense")).toBeNull();
    expect(await handleCodReply(db, "919876543210", "cod_cancel:SZTEST1")).toEqual({ orderId: "SZTEST1", action: "cancel_asked" });
    expect(await handleCodReply(db, "919876543210", "cod_cancel:SZTEST1")).toBeNull();
  });
});
