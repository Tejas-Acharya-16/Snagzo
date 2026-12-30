import { z } from "zod";
import { api, json, logLine, overLimit, readBody, sameOrigin, cloudflareContext } from "@/lib/server/http";
import { callCore, coreEnv } from "@/lib/server/core";

/**
 * Friday drop alerts. The browser's push address and the sizes it asked about go to the Java Commerce Core, which
 * keeps them and sends the Friday push. No name, phone or email is asked for or kept.
 */
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)\//;
const Subscribe = z.object({
  endpoint: z.string().max(600).regex(PUSH_HOSTS),
  fit: z.enum(["men", "women", "any"]).default("any"),
  sizes: z.array(z.string().regex(/^[A-Za-z0-9]{1,6}$/)).max(12).default([]),
});
const Remove = z.object({ endpoint: z.string().max(600).regex(PUSH_HOSTS) });

function publicKey(): string | null {
  const env = (cloudflareContext()?.env ?? {}) as Record<string, unknown>;
  const k = (typeof env.VAPID_PUBLIC_KEY === "string" ? env.VAPID_PUBLIC_KEY : process.env.VAPID_PUBLIC_KEY) ?? "";
  return /^[A-Za-z0-9_-]{80,100}$/.test(k) ? k : null;
}

/** The key a browser needs to subscribe, or null while alerts are not set up. */
export const GET = api("alerts", async () => json({ publicKey: coreEnv() ? publicKey() : null }));

export const POST = api("alerts", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "review")) return json({ error: "Too many tries. Wait a minute." }, 429);
  const env = coreEnv();
  if (!env || !publicKey()) return json({ error: "Drop alerts are not set up yet." }, 503);
  const body = await readBody(req, Subscribe);
  if (!body.ok) return body.res;
  try {
    const r = await callCore<{ ok?: boolean; error?: string }>(env, "/api/v1/alerts", body.data, req, 4000);
    return json(r.data, r.status);
  } catch (err) {
    logLine("warn", { msg: "alerts subscribe failed", reason: err instanceof Error ? err.name : "unknown" });
    return json({ error: "Could not turn on alerts just now. Try again in a minute." }, 503);
  }
});

export const DELETE = api("alerts", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  const env = coreEnv();
  if (!env) return json({ ok: true });
  const body = await readBody(req, Remove);
  if (!body.ok) return body.res;
  try {
    const r = await callCore<{ ok?: boolean }>(env, "/api/v1/alerts/remove", body.data, req, 4000);
    return json(r.data, r.status);
  } catch {
    return json({ error: "Could not turn off alerts just now. Try again in a minute." }, 503);
  }
});
