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

export async function callCore<T>(env: CoreEnv, path: string, payload: unknown, req: Request, timeoutMs: number): Promise<{ status: number; data: T }> {
  return breakers.core.run(async () => {
    const body = JSON.stringify(payload);
    const t = Math.floor(Date.now() / 1000);
    const requestId = req.headers.get("cf-ray") ?? crypto.randomUUID();
    const res = await fetch(env.url + path, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "content-type": "application/json",
        "x-snagzo-edge": `t=${t},s=${await edgeSignature(env.secret, t, "POST", path, body)}`,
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
