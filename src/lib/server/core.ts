import "server-only";
import { breakers, UpstreamError } from "./resilience";
import { clientIp, cloudflareContext, logLine } from "./http";
import type { CartQuote } from "@/lib/cart";
import type { CodeCtx } from "./orders";

/**
 * Client for the Java Commerce Core (core-service). The Worker stays the front door: it checks the request first,
 * then asks the Core, signed with a shared secret so nobody can reach the Core around the Worker. A short timeout and
 * a circuit breaker mean a sleeping free-tier Core costs a buyer at most one short wait, then the Worker answers alone.
 *
 * Settings (Cloudflare secrets/vars): CORE_URL, CORE_EDGE_SECRET, CORE_SHADOW=1 to compare quotes in the background.
 */
type CoreEnv = { url: string; secret: string; shadow: boolean };

export function coreEnv(): CoreEnv | null {
  const env = (cloudflareContext()?.env ?? {}) as Record<string, unknown>;
  const pick = (k: string) => (typeof env[k] === "string" ? (env[k] as string) : process.env[k]) ?? "";
  const url = pick("CORE_URL").replace(/\/+$/, "");
  const secret = pick("CORE_EDGE_SECRET");
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url) || secret.length < 32) return null;
  return { url, secret, shadow: pick("CORE_SHADOW") === "1" };
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** x-snagzo-edge: t=<unix>,s=<hex HMAC-SHA256(secret, "t\nMETHOD\n/path\nsha256hex(body)")>. Same as EdgeSignature.java. */
export async function edgeSignature(secret: string, t: number, method: string, path: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const bodyHash = hex(await crypto.subtle.digest("SHA-256", enc.encode(body)));
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}\n${method.toUpperCase()}\n${path}\n${bodyHash}`)));
}

/** A W3C traceparent carrying the request id, so a slow call can be followed from the Worker into the Core. */
function traceparent(requestId: string): string {
  const id = requestId.replace(/[^a-f0-9]/gi, "").toLowerCase().padEnd(32, "0").slice(0, 32);
  const span = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `00-${id}-${span}-01`;
}

export async function callCore<T>(env: CoreEnv, path: string, payload: unknown, req: Request, timeoutMs: number, method: "POST" | "GET" = "POST"): Promise<{ status: number; data: T }> {
  return breakers.core.run(async () => {
    const body = method === "GET" ? "" : JSON.stringify(payload);
    const t = Math.floor(Date.now() / 1000);
    const requestId = req.headers.get("cf-ray") ?? crypto.randomUUID();
    const res = await fetch(env.url + path, {
      method,
      body: method === "GET" ? undefined : body,
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "content-type": "application/json",
        "x-snagzo-edge": `t=${t},s=${await edgeSignature(env.secret, t, method, path, body)}`,
        "x-client-ip": clientIp(req),
        "x-request-id": /^[A-Za-z0-9-]{8,64}$/.test(requestId) ? requestId : crypto.randomUUID(),
        traceparent: traceparent(requestId),
      },
    });
    if (res.status >= 500 || res.status === 429 || res.status === 408) throw new UpstreamError("core", res.status);
    return { status: res.status, data: (await res.json()) as T };
  });
}

/**
 * Strangler step one: the Worker's own quote is what the buyer gets; the Core prices the same bag in the background
 * and any difference is logged (`quote_shadow`). Once it has matched on real traffic for a while, the Core can take over.
 */
export function shadowQuote(req: Request, input: { ids: string[]; code: string; payment: string; fixes?: string[]; ctx: CodeCtx }, edge: CartQuote) {
  const env = coreEnv();
  const cf = cloudflareContext();
  if (!env?.shadow || !cf?.ctx) return;
  const work = (async () => {
    try {
      const r = await callCore<{ quote?: CartQuote; catalogVersion?: string; error?: string }>(env, "/api/v1/quote", input, req, 4000);
      const sameCatalog = r.data.catalogVersion === process.env.SNAGZO_CATALOG_VERSION;
      const diff = r.data.quote ? differences(edge, r.data.quote) : ["no quote"];
      logLine(diff.length && sameCatalog ? "warn" : "info", {
        msg: "quote_shadow", match: diff.length === 0, sameCatalog, status: r.status, diff: diff.slice(0, 6), items: input.ids.length,
      });
    } catch (err) {
      logLine("info", { msg: "quote_shadow", match: null, error: err instanceof Error ? err.name : "unknown" });
    }
  })();
  cf.ctx.waitUntil(work);
}

export function differences(a: CartQuote, b: CartQuote): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof CartQuote>;
  return [...keys].filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)).map(String);
}

/**
 * The order id for a checkout, from the buyer's idempotency key: a retry of the same checkout gets the same id, so the
 * Core finds the order it already made instead of making a second one. Same shape as newOrderId().
 */
export async function orderIdFor(key: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`order:${key}`)));
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return "SZ" + Array.from(d.slice(0, 16), (b) => A[b % A.length]).join("");
}

export type CorePlaced = { status: number; payload: unknown };

/**
 * Strangler step two, behind CORE_CHECKOUT=1: the Core places the order. First a quick signed ping; if the Core is
 * asleep, slow or not ready, null comes back and the Worker places the order itself (nothing was sent yet). Once the
 * order is sent, there is no second try here: a timeout answers "try again", and the retry reaches the same order id.
 */
export async function placeViaCore(req: Request, body: { payment: "prepaid" | "cod" } & Record<string, unknown>, orderId: string): Promise<CorePlaced | null> {
  const env = coreEnv();
  const cfg = (cloudflareContext()?.env ?? {}) as Record<string, unknown>;
  const on = (typeof cfg.CORE_CHECKOUT === "string" ? cfg.CORE_CHECKOUT : process.env.CORE_CHECKOUT) === "1";
  if (!env || !on) return null;
  try {
    const ping = await callCore<{ database?: boolean; payments?: boolean; encrypted?: boolean }>(env, "/api/v1/ping", null, req, 800, "GET");
    const ready = ping.status === 200 && ping.data.database === true && ping.data.encrypted === true && (body.payment === "cod" || ping.data.payments === true);
    if (!ready) { logLine("info", { msg: "core checkout skipped", reason: "not ready" }); return null; }
  } catch (err) {
    logLine("info", { msg: "core checkout skipped", reason: err instanceof Error ? err.name : "unknown" });
    return null;
  }
  try {
    const r = await callCore<Record<string, unknown>>(env, "/api/v1/checkout", { ...body, orderId }, req, 9000);
    logLine("info", { msg: "core checkout", status: r.status });
    return { status: r.status, payload: r.data };
  } catch (err) {
    logLine("warn", { msg: "core checkout failed after sending", reason: err instanceof Error ? err.name : "unknown" });
    return { status: 503, payload: { error: "Could not place the order. Nothing was charged. Please try again." } };
  }
}
