import "server-only";
import type { z } from "zod";
import { testMode } from "@/config/site";
import { CircuitOpenError } from "./resilience";

const MAX_BODY = 16 * 1024;
const hits = new Map<string, { n: number; reset: number }>();

const MAX_TRACKED = 5_000;

/**
 * Who is calling. Cloudflare sets cf-connecting-ip itself and overwrites anything the visitor sends.
 * The FIRST x-forwarded-for entry is whatever the visitor typed, so it is never used; the last one was added by our own proxy.
 */
export function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const hops = (req.headers.get("x-forwarded-for") ?? "").split(",").map((h) => h.trim()).filter(Boolean);
  return hops.at(-1) ?? "local";
}

/**
 * Requests allowed per minute from one address, per kind of request. Each kind has its own counter,
 * so a buyer who changes their bag a lot is never blocked at checkout by those earlier calls.
 * Indian mobile networks put many people behind one address, so the buying limits are generous;
 * the AI chat is the strict one, because every message there can cost money.
 */
export const LIMITS = {
  quote: 60,
  order: 30,
  checkout: 20,
  verify: 40,
  chat: 12,
  track: 6,
  review: 6,
  view: 120,
  admin: 10,
  fit: 30,
  tryon: 3,
} as const;
export type LimitKind = keyof typeof LIMITS;

/** The Cloudflare Workers rate-limit binding for each kind (see wrangler.jsonc, "ratelimits"). */
export const LIMIT_BINDINGS: Record<LimitKind, string> = {
  quote: "RL_QUOTE",
  order: "RL_ORDER",
  checkout: "RL_CHECKOUT",
  verify: "RL_VERIFY",
  chat: "RL_CHAT",
  track: "RL_TRACK",
  review: "RL_REVIEW",
  view: "RL_VIEW",
  admin: "RL_ADMIN",
  fit: "RL_FIT",
  tryon: "RL_TRYON",
};

/** Best-effort limit inside one Workers instance. */
export function limited(req: Request, kind: LimitKind): boolean {
  const perMinute = LIMITS[kind] * (testMode ? 50 : 1); // the browser tests all come from one address
  const key = `${kind}:${clientIp(req)}`;
  const t = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < t) {
    if (hits.size >= MAX_TRACKED) prune(t);
    hits.set(key, { n: 1, reset: t + 60_000 });
    return false;
  }
  h.n++;
  return h.n > perMinute;
}

type RateLimiter = { limit(opts: { key: string }): Promise<{ success: boolean }> };

type CloudflareContext = { env?: Record<string, unknown>; ctx?: { waitUntil(p: Promise<unknown>): void } };

/** The Cloudflare request context, when running on Workers. OpenNext keeps it on this global; elsewhere it is missing. */
export function cloudflareContext(): CloudflareContext | null {
  return ((globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")] as CloudflareContext | undefined) ?? null;
}

function cloudflareEnv(): Record<string, unknown> | null {
  return cloudflareContext()?.env ?? null;
}

/**
 * The limit to use in routes. First the instance counter, then Cloudflare's rate limiter, which counts
 * across every instance in a Cloudflare location. If the Cloudflare limiter is missing or fails, the
 * instance counter still applies: a buyer is never blocked because the limiter had a problem.
 */
export async function overLimit(req: Request, kind: LimitKind): Promise<boolean> {
  if (limited(req, kind)) return true;
  if (testMode) return false;
  return cloudflareSaysOver(req, kind);
}

/** Asks Cloudflare's limiter. False when the limiter is missing or fails. */
export async function cloudflareSaysOver(req: Request, kind: LimitKind): Promise<boolean> {
  const rl = cloudflareEnv()?.[LIMIT_BINDINGS[kind]] as RateLimiter | undefined;
  if (!rl || typeof rl.limit !== "function") return false;
  try {
    const { success } = await rl.limit({ key: `${kind}:${clientIp(req)}` });
    return !success;
  } catch {
    return false;
  }
}

/** Keeps the counter table from growing without limit when someone sends from many addresses. */
function prune(now: number) {
  for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
  if (hits.size >= MAX_TRACKED) hits.clear(); // under a flood, forgetting everyone is safer than running out of memory; Cloudflare's limiter still counts
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Reads a small JSON body and checks it against a schema. Never trusts the browser. */
export async function readBody<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<{ ok: true; data: z.infer<T> } | { ok: false; res: Response }> {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return { ok: false, res: json({ error: "Send JSON." }, 415) };
  const text = await req.text();
  if (text.length > MAX_BODY) return { ok: false, res: json({ error: "Too large." }, 413) };
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, res: json({ error: "Bad JSON." }, 400) }; }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return { ok: false, res: json({ error: "Please check the highlighted fields.", issues }, 400) };
  }
  return { ok: true, data: parsed.data };
}

/** Only accept POSTs from our own pages. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin fetches from older browsers may omit it; the body checks still apply
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}

/** One JSON line per log entry, so Cloudflare's log search can filter by route, status or request id. Never log bodies. */
export function logLine(level: "info" | "warn" | "error", fields: Record<string, unknown>) {
  const line = JSON.stringify({ level, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else if (!testMode) console.log(line);
}

/** Cloudflare's ray id identifies the request in its dashboard too; elsewhere, a fresh random id. */
export function requestIdFor(req: Request): string {
  const ray = req.headers.get("cf-ray") ?? "";
  return /^[A-Za-z0-9-]{8,64}$/.test(ray) ? ray : crypto.randomUUID();
}

const DEFAULT_FAIL = "Something went wrong on our side. Please try again in a minute.";

/**
 * Wraps an API route: every response carries x-request-id, every call is logged as one line (route, status, time),
 * and an unexpected error becomes a calm 503 with the request id instead of a crash page. The buyer can quote the id.
 */
export function api<C>(route: string, handler: (req: Request, ctx: C) => Promise<Response>, failMessage = DEFAULT_FAIL) {
  return async (req: Request, ctx?: C): Promise<Response> => {
    const requestId = requestIdFor(req);
    const started = Date.now();
    let res: Response;
    try {
      res = await handler(req, ctx as C);
    } catch (err) {
      const open = err instanceof CircuitOpenError;
      logLine("error", {
        route, requestId, msg: open ? "a service is unavailable (circuit open)" : "unhandled error",
        error: err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 200) : "unknown",
      });
      res = json({ error: failMessage, requestId }, 503);
      res.headers.set("Retry-After", open ? "20" : "5");
    }
    const headers = new Headers(res.headers);
    headers.set("x-request-id", requestId);
    const out = new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    logLine(out.status >= 500 ? "error" : "info", { route, method: req.method, status: out.status, ms: Date.now() - started, requestId });
    return out;
  };
}
