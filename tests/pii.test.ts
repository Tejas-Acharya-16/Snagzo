import { afterEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

vi.hoisted(() => { process.env.NEXT_PUBLIC_SNAGZO_TEST = "1"; });

import { open, phoneHash, piiKeys, seal } from "@/lib/server/pii";
import { SupabaseStore, type Order } from "@/lib/server/store";
import { resetBreakers } from "@/lib/server/resilience";

const k = () => randomBytes(32).toString("base64");
const ENV = { PII_KEY: k(), PII_HASH_KEY: k() };
const ADDR = { name: "Asha Rao", phone: "9876543210", email: "", line1: "12, 4th Cross, Jayanagar", line2: "", city: "Bengaluru", state: "Karnataka" as const, pincode: "560041" };

describe("sealing customer details", () => {
  const keys = piiKeys(ENV)!;
  it("round-trips, and never stores the plain text", () => {
    const s = seal(ADDR, "order:SZ1", keys);
    expect(s).not.toMatch(/Asha|9876543210|Jayanagar/);
    expect(open(s, "order:SZ1", keys)).toEqual(ADDR);
    expect(seal(ADDR, "order:SZ1", keys)).not.toBe(s); // a fresh IV every time
  });
  it("will not open on another row, after tampering, or with the wrong key", () => {
    const s = seal(ADDR, "order:SZ1", keys);
    expect(() => open(s, "order:SZ2", keys)).toThrow();
    // Flip one bit in the ciphertext and, separately, in the auth tag (layout: 12-byte IV, 16-byte tag, ciphertext).
    const [id, body] = s.split(".") as [string, string];
    const flip = (at: number) => {
      const raw = Buffer.from(body, "base64url");
      raw[at] = (raw[at] ?? 0) ^ 0x01;
      return `${id}.${raw.toString("base64url")}`;
    };
    expect(() => open(flip(30), "order:SZ1", keys)).toThrow();
    expect(() => open(flip(14), "order:SZ1", keys)).toThrow();
    expect(() => open(s, "order:SZ1", piiKeys({ PII_KEY: k(), PII_HASH_KEY: k() })!)).toThrow(/No key/);
  });
  it("still opens old values after a key rotation", () => {
    const s = seal(ADDR, "order:SZ1", keys);
    const rotated = piiKeys({ PII_KEY: k(), PII_HASH_KEY: ENV.PII_HASH_KEY, PII_KEY_PREVIOUS: ENV.PII_KEY })!;
    expect(open(s, "order:SZ1", rotated)).toEqual(ADDR);
  });
  it("hashes phone numbers the same way however they are written, and differently per key", () => {
    expect(phoneHash("98765 43210", keys)).toBe(phoneHash("+91 9876543210", keys));
    expect(phoneHash("9876543210", keys)).not.toBe(phoneHash("9876543210", piiKeys({ PII_KEY: k(), PII_HASH_KEY: k() })!));
  });
  it("refuses half or broken key setups instead of running unprotected", () => {
    expect(piiKeys({})).toBeNull();
    expect(() => piiKeys({ PII_KEY: k() })).toThrow(/both/);
    expect(() => piiKeys({ PII_KEY: "c2hvcnQ=", PII_HASH_KEY: k() })).toThrow(/32 bytes/);
    const same = k();
    expect(() => piiKeys({ PII_KEY: same, PII_HASH_KEY: same })).toThrow(/different/);
  });
});

describe("Supabase store with encryption on", () => {
  afterEach(() => { vi.unstubAllGlobals(); resetBreakers(); });

  it("sends sealed details and a phone hash, never the plain phone or address, and reads them back", async () => {
    const keys = piiKeys(ENV)!;
    const sent: { url: string; body: Record<string, unknown> | null }[] = [];
    let saved: Record<string, unknown> | null = null;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      sent.push({ url, body });
      if (init?.method === "POST" && url.endsWith("/orders")) { saved = body; return new Response("", { status: 201 }); }
      if (url.includes("/orders?id=eq.")) return Response.json([saved]);
      return Response.json([]);
    }));
    const store = new SupabaseStore("https://db.example", "service", keys);
    const order: Order = {
      id: "SZTESTPII0001", createdAt: new Date().toISOString(), status: "pending_payment", payment: "cod", items: [],
      quote: { total: 999 } as Order["quote"], address: ADDR, phone: ADDR.phone, razorpayOrderId: null, paymentId: null, referralCode: null,
    };
    await store.createOrder(order);
    const body = sent[0]!.body!;
    expect(JSON.stringify(body)).not.toMatch(/9876543210|Jayanagar|Asha/);
    expect(body).toMatchObject({ phone: null, address: null, phone_hash: phoneHash(ADDR.phone, keys) });
    const back = await store.getOrder("SZTESTPII0001");
    expect(back?.address).toEqual(ADDR);
    expect(back?.phone).toBe(ADDR.phone);

    await store.paidOrdersForPhone(ADDR.phone);
    const lookup = decodeURIComponent(sent.at(-1)!.url);
    expect(lookup).toContain(`phone_hash.eq.${phoneHash(ADDR.phone, keys)}`);
  });
  it("seals referral phones too, so the owner can still send rewards with npm run orders", async () => {
    const keys = piiKeys(ENV)!;
    let row: Record<string, unknown> | null = null;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") { row = JSON.parse(String(init.body)); return new Response("", { status: 201 }); }
      if (url.includes("referral_codes?code=eq.")) return Response.json([row]);
      return Response.json([]);
    }));
    const store = new SupabaseStore("https://db.example", "service", keys);
    const code = await store.referralCodeFor(ADDR.phone);
    expect(JSON.stringify(row)).not.toContain(ADDR.phone);
    expect(await store.referralOwner(code)).toBe(ADDR.phone);
  });
});
