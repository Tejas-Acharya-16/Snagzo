import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => { process.env.NEXT_PUBLIC_SNAGZO_TEST = "1"; });

import { CircuitBreaker, CircuitOpenError, isRetryable, retry, UpstreamError } from "@/lib/server/resilience";
import { api } from "@/lib/server/http";
import { GET as health } from "@/app/api/health/route";

describe("circuit breaker", () => {
  it("opens after the threshold, refuses at once while open, lets one trial through later, and closes on success", async () => {
    let t = 0;
    const b = new CircuitBreaker("svc", { failureThreshold: 3, openMs: 1000, now: () => t });
    const fail = () => b.run(async () => { throw new UpstreamError("svc", 503); });
    for (let i = 0; i < 3; i++) await expect(fail()).rejects.toBeInstanceOf(UpstreamError);
    expect(b.state()).toBe("open");
    let called = false;
    await expect(b.run(async () => { called = true; })).rejects.toBeInstanceOf(CircuitOpenError);
    expect(called).toBe(false);
    t = 1000;
    expect(b.state()).toBe("half_open");
    await expect(b.run(async () => "ok")).resolves.toBe("ok");
    expect(b.state()).toBe("closed");
  });
  it("re-opens straight away if the trial call fails", async () => {
    let t = 0;
    const b = new CircuitBreaker("svc", { failureThreshold: 2, openMs: 100, now: () => t });
    for (let i = 0; i < 2; i++) await b.run(async () => { throw new UpstreamError("svc", 500); }).catch(() => {});
    t = 100;
    await b.run(async () => { throw new UpstreamError("svc", 500); }).catch(() => {});
    expect(b.state()).toBe("open");
  });
  it("lets only one trial run at a time while half-open", async () => {
    let t = 0;
    const b = new CircuitBreaker("svc", { failureThreshold: 1, openMs: 10, now: () => t });
    await b.run(async () => { throw new UpstreamError("svc", 500); }).catch(() => {});
    t = 10;
    let release!: () => void;
    const slow = b.run(() => new Promise<void>((r) => { release = r; }));
    await expect(b.run(async () => "second")).rejects.toBeInstanceOf(CircuitOpenError);
    release();
    await slow;
    expect(b.state()).toBe("closed");
  });
  it("does not count our own bad requests (4xx) against the service", async () => {
    const b = new CircuitBreaker("svc", { failureThreshold: 1, isFailure: isRetryable });
    await b.run(async () => { throw new UpstreamError("svc", 400); }).catch(() => {});
    expect(b.state()).toBe("closed");
  });
});

describe("retry with backoff", () => {
  it("retries network errors and 5xx with jittered, capped waits", async () => {
    const waits: number[] = [];
    let n = 0;
    const out = await retry(async () => { if (++n < 3) throw new UpstreamError("db", 503); return "done"; }, {
      attempts: 4, baseMs: 100, maxMs: 150, retryOn: isRetryable, sleep: async (ms) => { waits.push(ms); }, random: () => 0.999,
    });
    expect(out).toBe("done");
    expect(waits).toEqual([99, 149]);
  });
  it("never retries a 4xx, and gives up after the last attempt", async () => {
    let n = 0;
    await expect(retry(async () => { n++; throw new UpstreamError("db", 404); }, { retryOn: isRetryable, sleep: async () => {} })).rejects.toThrow(/404/);
    expect(n).toBe(1);
    n = 0;
    await expect(retry(async () => { n++; throw new TypeError("fetch failed"); }, { attempts: 3, retryOn: isRetryable, sleep: async () => {} })).rejects.toThrow();
    expect(n).toBe(3);
  });
  it("knows which failures are worth retrying", () => {
    expect([408, 429, 500, 503].map((s) => new UpstreamError("x", s).retryable)).toEqual([true, true, true, true]);
    expect([400, 401, 404, 409].map((s) => new UpstreamError("x", s).retryable)).toEqual([false, false, false, false]);
    const timeout = new Error("t"); timeout.name = "TimeoutError";
    expect(isRetryable(timeout)).toBe(true);
    expect(isRetryable(new Error("plain"))).toBe(false);
  });
});

describe("API wrapper", () => {
  it("tags every response with a request id, preferring Cloudflare's ray id", async () => {
    const h = api("t", async () => Response.json({ ok: true }));
    const a = await h(new Request("http://x/api/t"));
    expect(a.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    const b = await h(new Request("http://x/api/t", { headers: { "cf-ray": "8f1c2a3b4c5d6e7f-BLR" } }));
    expect(b.headers.get("x-request-id")).toBe("8f1c2a3b4c5d6e7f-BLR");
    const c = await h(new Request("http://x/api/t", { headers: { "cf-ray": "<script>" } }));
    expect(c.headers.get("x-request-id")).not.toBe("<script>");
  });
  it("turns a crash into a calm 503 with the request id and no internals", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const h = api("t", async () => { throw new Error("secret stack detail at db.ts:42"); }, "Try again soon.");
    const res = await h(new Request("http://x/api/t"));
    const body = await res.json();
    expect(res.status).toBe(503);
    expect(body).toEqual({ error: "Try again soon.", requestId: res.headers.get("x-request-id") });
    expect(JSON.stringify(body)).not.toMatch(/db\.ts|stack/);
    expect(res.headers.get("retry-after")).toBe("5");
  });
  it("health check answers without touching the database and shows the breakers", async () => {
    const res = await health(new Request("http://x/api/health"));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, service: "snagzo", breakers: { db: "closed", payments: "closed", ai: "closed" } });
    expect(JSON.stringify(body)).not.toMatch(/key|secret|token/i);
  });
});
