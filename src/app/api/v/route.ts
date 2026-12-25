import { z } from "zod";
import { adminData } from "@/lib/server/admin/data";
import { countedPath, deviceOf, fingerprint, isBot, optedOut, referrerHost } from "@/lib/server/analytics";
import { isFunnelStep } from "@/lib/funnel";
import { api, clientIp, cloudflareContext, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const Body = z.object({ p: z.string().max(400), r: z.string().max(400).nullable().optional(), s: z.string().max(40).optional() });

/**
 * One page view (or one funnel step) from the site's own pages (components/ViewBeacon.tsx). Answers 204 whatever happens, so a visitor
 * never waits on it or sees an error; the count is written after the answer.
 */
export const POST = api("view", async (req) => {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (!sameOrigin(req) || optedOut(req)) return done;
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return done;
  if (await overLimit(req, "view")) return done;
  const body = await readBody(req, Body);
  if (!body.ok) return json({ error: "Bad view." }, 400);
  const page = countedPath(body.data.p);
  const data = adminData();
  if (!page || !data) return done;
  // a funnel step (lib/funnel.ts): added to bag, pressed Pay and so on. Counted the same private way as a view.
  const stepName = body.data.s;
  if (stepName !== undefined) {
    if (!isFunnelStep(stepName)) return json({ error: "Bad step." }, 400);
    const write = fingerprint(clientIp(req), ua).then((fp) => data.recordStep(stepName, fp)).catch(() => {});
    const ctx = cloudflareContext()?.ctx;
    if (ctx) ctx.waitUntil(write);
    else await write;
    return done;
  }
  const view = {
    ...page,
    fp: await fingerprint(clientIp(req), ua),
    referrer: referrerHost(body.data.r, new URL(req.url).hostname),
    device: deviceOf(ua),
  };
  const write = data.recordView(view).catch(() => {});
  const ctx = cloudflareContext()?.ctx;
  if (ctx) ctx.waitUntil(write);
  else await write;
  return done;
});
