import { describe, expect, it, vi, beforeEach } from "vitest";

// Test mode: ordering open, demo payments, the in-memory store.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SNAGZO_TEST = "1";
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

import { epochMicros, eventHash, GENESIS, pgJsonbText, verifyChain, type ChainEvent } from "@/lib/events/chain";
import { consume, drain, publishOnce, retryDelay, type MessageLike, type QueueLike } from "@/lib/events/pipeline";
import { alertText, makeNotifier, ownerAlerts } from "@/lib/events/handlers";
import { EventMessage, toMessage } from "@/lib/events/types";
import { runConsumer, runCron } from "@/lib/events/jobs";
import { MemoryStore } from "@/lib/server/store";
import { confirmPayment, placeOrder } from "@/lib/server/orders";
import { POST as checkout } from "@/app/api/checkout/route";

const ADDR = { name: "Asha Rao", phone: "9876543210", email: "", line1: "12, 4th Cross, Jayanagar", line2: "", city: "Bengaluru", state: "Karnataka" as const, pincode: "560041" };

describe("tamper-evident order history", () => {
  it("hashes exactly like Postgres (vector from supabase/tests/05_events.sql)", () => {
    const h = eventHash(GENESIS, "SZTEST", 1, "order.created", "pending_payment", { total: 1299, pieces: ["a"], payment: "cod", from: null }, "2026-12-19T10:00:00.123456+00:00");
    expect(h).toBe("be12b4e900783912c6783b1aa911755f53b5c3b5c05795732bc0f7ce174ade8a");
  });
  it("prints jsonb the way Postgres does: keys by length, then bytes", () => {
    expect(pgJsonbText({ total: 1299, pieces: ["a"], payment: "cod", from: null })).toBe('{"from": null, "total": 1299, "pieces": ["a"], "payment": "cod"}');
    expect(() => pgJsonbText({ x: 1.5 })).toThrow();
  });
  it("reads every timestamp shape PostgREST and JavaScript produce", () => {
    expect(epochMicros("2026-12-19T10:00:00.123456+00:00")).toBe("1797674400123456");
    expect(epochMicros("2026-12-19T10:00:00.123Z")).toBe("1797674400123000");
    expect(epochMicros("2026-12-19T15:30:00+05:30")).toBe("1797674400000000");
    expect(epochMicros("2026-12-19 10:00:00.5+00")).toBe("1797674400500000");
    expect(() => epochMicros("yesterday")).toThrow();
  });

  it("records one chained event per change, with no phone or address", async () => {
    const store = new MemoryStore();
    const r = await placeOrder(store, { ids: ["smp-overshirt-olive"], code: "", payment: "prepaid", address: ADDR });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    await confirmPayment(store, { orderId: r.orderId, demo: true });
    await confirmPayment(store, { orderId: r.orderId, demo: true }); // a repeat writes nothing
    const mine = store.events.filter((e) => e.order_id === r.orderId);
    expect(mine.map((e) => e.type)).toEqual(["order.created", "order.paid"]);
    expect(mine[1]!.prev_hash).toBe(mine[0]!.hash);
    expect(verifyChain(mine)).toEqual({ ok: true, events: 2 });
    expect(JSON.stringify(mine)).not.toMatch(/9876543210|Jayanagar|Asha/);
  });

  it("detects an edited, removed or relinked event", async () => {
    const store = new MemoryStore();
    const r = await placeOrder(store, { ids: ["smp-shirt-sky"], code: "", payment: "cod", address: ADDR });
    if (!r.ok) throw new Error("order failed");
    const evs = store.events.filter((e) => e.order_id === r.orderId) as ChainEvent[];
    expect(evs.map((e) => e.type)).toEqual(["order.created", "order.cod_placed"]);
    expect(verifyChain([{ ...evs[0]!, data: { ...(evs[0]!.data as object), total: 1 } }, evs[1]!])).toEqual({ ok: false, seq: 1, reason: "hash" });
    expect(verifyChain([evs[1]!])).toEqual({ ok: false, seq: 2, reason: "gap" });
    expect(verifyChain([evs[0]!, { ...evs[1]!, prev_hash: GENESIS }])).toEqual({ ok: false, seq: 2, reason: "link" });
  });
});

function fakeQueue() {
  const sent: EventMessage[] = [];
  const q: QueueLike = { async sendBatch(msgs) { for (const m of msgs) sent.push(m.body); } };
  return { q, sent };
}

function msg(body: unknown, attempts = 1) {
  const m = { id: Math.random().toString(36).slice(2), body, attempts, acked: false, retried: null as null | number, ack() { m.acked = true; }, retry(o?: { delaySeconds?: number }) { m.retried = o?.delaySeconds ?? 0; } };
  return m;
}

async function storeWithPaidOrder() {
  const store = new MemoryStore();
  const r = await placeOrder(store, { ids: ["smp-jeans-indigo"], code: "", payment: "prepaid", address: ADDR });
  if (!r.ok) throw new Error("order failed");
  await confirmPayment(store, { orderId: r.orderId, demo: true });
  return { store, orderId: r.orderId };
}

describe("outbox publisher", () => {
  it("puts each new event on the queue once and marks it published", async () => {
    const { store } = await storeWithPaidOrder();
    const { q, sent } = fakeQueue();
    expect(await publishOnce(store, q)).toBe(2);
    expect(await publishOnce(store, q)).toBe(0);
    expect(sent.map((m) => m.type)).toEqual(["order.created", "order.paid"]);
    expect(sent.every((m) => EventMessage.safeParse(m).success)).toBe(true);
  });
  it("sends again if marking failed (at-least-once), and drains a backlog in batches", async () => {
    const { store } = await storeWithPaidOrder();
    const { q, sent } = fakeQueue();
    const flaky = Object.assign(Object.create(Object.getPrototypeOf(store)), store) as MemoryStore;
    flaky.markPublished = async () => { throw new Error("db down"); };
    await expect(publishOnce(flaky, q)).rejects.toThrow();
    expect(await drain(store, q, 5, 1)).toBe(2);
    expect(sent.length).toBe(4); // 2 from the failed round, 2 again: consumers skip the repeats
  });
});

describe("queue consumer", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("alerts the owner once per event even when the queue delivers it twice", async () => {
    const { store } = await storeWithPaidOrder();
    const paid = toMessage(store.events.find((e) => e.type === "order.paid")!);
    const created = toMessage(store.events.find((e) => e.type === "order.created")!);
    const notes: string[] = [];
    const h = ownerAlerts(async (t) => { notes.push(t); });
    const batch = [msg(created), msg(paid), msg(paid)];
    expect(await consume(batch, store, [h])).toEqual({ acked: 3, retried: 0, dropped: 0 });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^New paid order SZ/);
  });
  it("retries a failed handler later with a growing delay and records no receipt", async () => {
    const { store } = await storeWithPaidOrder();
    const paid = toMessage(store.events.find((e) => e.type === "order.paid")!);
    const m = msg(paid, 3);
    const r = await consume([m], store, [ownerAlerts(async () => { throw new Error("telegram down"); })]);
    expect(r.retried).toBe(1);
    expect(m.retried).toBe(40);
    expect(await store.handled(paid.id, "owner-alert")).toBe(false);
    expect([1, 2, 3, 6, 9].map(retryDelay)).toEqual([10, 20, 40, 300, 300]);
  });
  it("drops a message that is not a valid event instead of retrying it forever", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const m = msg({ hello: "world" });
    expect(await consume([m], new MemoryStore(), [])).toEqual({ acked: 0, retried: 0, dropped: 1 });
    expect(m.acked).toBe(true);
  });
  it("waits and retries when the database is not set up", async () => {
    const m = msg({});
    expect(await runConsumer([m], {}, null)).toEqual({ acked: 0, retried: 1, dropped: 0 });
    expect(m.retried).toBe(300);
  });
});

describe("owner alerts", () => {
  const base = { v: 1 as const, id: 7, orderId: "SZABCDEFGH12", seq: 2, status: "paid", createdAt: "2026-12-19T10:00:00Z", hash: "a".repeat(64) };
  it("says what to do, in rupees, with no buyer details", () => {
    expect(alertText({ ...base, type: "order.paid", data: { payment: "prepaid", total: 1299, pieces: ["a", "b"] } })).toBe("New paid order SZABCDEFGH12: ₹1,299, 2 pieces. Pack it today.");
    expect(alertText({ ...base, type: "order.cod_placed", data: { payment: "cod", total: 649, pieces: ["a"] } })).toBe("New cash on delivery order SZABCDEFGH12: ₹649, 1 piece. Pack it today.");
    expect(alertText({ ...base, type: "order.needs_refund", data: { payment: "prepaid", total: 1299, pieces: ["a"] } })).toMatch(/^Refund needed: order SZABCDEFGH12\..*₹1,299/);
  });
  it("sends to Telegram only when both secrets are set, and treats a failed send as a failure", async () => {
    const calls: string[] = [];
    const ok = (async (url: string) => { calls.push(url); return new Response("{}", { status: 200 }); }) as unknown as typeof fetch;
    await makeNotifier({ TELEGRAM_BOT_TOKEN: "t0k", TELEGRAM_CHAT_ID: "42" }, ok)("hi");
    expect(calls).toEqual(["https://api.telegram.org/bott0k/sendMessage"]);
    const bad = (async () => new Response("no", { status: 502 })) as unknown as typeof fetch;
    await expect(makeNotifier({ TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" }, bad)("hi")).rejects.toThrow(/502/);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await makeNotifier({ TELEGRAM_BOT_TOKEN: "t" }, bad)("only logged");
    expect(log).toHaveBeenCalledOnce();
  });
});

describe("cron", () => {
  it("skips quietly without a database, and publishes the backlog with one", async () => {
    expect(await runCron({}, null)).toEqual({ skipped: "Supabase is not set up" });
    const { store } = await storeWithPaidOrder();
    const { q, sent } = fakeQueue();
    vi.spyOn(console, "log").mockImplementation(() => {});
    const r = await runCron({ ORDER_EVENTS: q }, store);
    expect(r).toMatchObject({ published: 2 });
    expect(sent).toHaveLength(2);
  });
});

describe("checkout idempotency", () => {
  const req = (body: unknown, key?: string) =>
    new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "idempotency-key": key } : {}) },
      body: JSON.stringify(body),
    });
  beforeEach(() => { globalThis.__snagzoStore = new MemoryStore(); });

  it("gives a retried checkout the same order instead of a second one", async () => {
    const body = { ids: ["smp-top-blush"], code: "", payment: "prepaid", address: ADDR };
    const a = await checkout(req(body, "key-aaaaaaaaaaaaaaaa"));
    const b = await checkout(req(body, "key-aaaaaaaaaaaaaaaa"));
    const ja = await a.json(); const jb = await b.json();
    expect(a.status).toBe(200);
    expect(jb.orderId).toBe(ja.orderId);
    expect(b.headers.get("idempotent-replayed")).toBe("true");
    expect(a.headers.get("x-request-id")).toBeTruthy();
    const store = globalThis.__snagzoStore as MemoryStore;
    expect(store.orders.size).toBe(1);
  });
  it("refuses the same key for a different order, and a malformed key", async () => {
    const body = { ids: ["smp-top-blush"], code: "", payment: "prepaid", address: ADDR };
    await checkout(req(body, "key-bbbbbbbbbbbbbbbb"));
    const other = await checkout(req({ ...body, ids: ["smp-tee-ink"] }, "key-bbbbbbbbbbbbbbbb"));
    expect(other.status).toBe(422);
    expect((await checkout(req(body, "short"))).status).toBe(400);
  });
  it("keeps a refusal too: the same retry is refused the same way", async () => {
    const body = { ids: ["does-not-exist"], code: "", payment: "prepaid", address: ADDR };
    const a = await checkout(req(body, "key-cccccccccccccccc"));
    const b = await checkout(req(body, "key-cccccccccccccccc"));
    expect(a.status).toBe(409);
    expect(b.status).toBe(409);
    expect(b.headers.get("idempotent-replayed")).toBe("true");
  });
});

describe("fetch is called the way Workers allow", () => {
  // Cloudflare Workers throw "Illegal invocation" when fetch runs with `this` set to another object.
  // That is what broke the live cron on 25 Dec 2026: SupabaseEvents called this.fetchImpl(...).
  const strictFetch = (body: unknown) =>
    function (this: unknown) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    } as unknown as typeof fetch;

  it("runs the cron housekeeping against Supabase without a this-bound fetch", async () => {
    const { eventSource } = await import("@/lib/events/jobs");
    const src = eventSource({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test" }, strictFetch({ released: 0 }));
    expect(src).not.toBeNull();
    await expect(runCron({}, src)).resolves.toMatchObject({ published: 0, housekeeping: { released: 0 } });
  });

  it("admin data and catalogue calls work with a this-bound fetch too", async () => {
    const { SupabaseAdminData } = await import("@/lib/server/admin/data");
    const { GitHubCatalogue } = await import("@/lib/server/admin/catalogue");
    await expect(new SupabaseAdminData("https://x.supabase.co", "k", strictFetch([])).stockCounts()).resolves.toBeDefined();
    const gh = new GitHubCatalogue("t", "o/r", "main", strictFetch({ object: { sha: "a" }, content: Buffer.from("[]").toString("base64"), encoding: "base64" }));
    await expect(gh.read()).resolves.toEqual({ products: [], version: "a" });
  });
});
