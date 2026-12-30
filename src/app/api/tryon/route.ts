import { z } from "zod";
import { getProduct } from "@/lib/products";
import { api, cloudflareContext, json, logLine, overLimit, sameOrigin } from "@/lib/server/http";
import { callCore, coreEnv } from "@/lib/server/core";

/**
 * "See it on me": the buyer's photo goes through to the Java Commerce Core and the try-on Space, and one picture comes
 * back. Nothing here writes, logs or keeps the photo. The buyer must tick the consent box on the page themselves.
 */
const MAX = 3_500_000;
const Body = z.object({
  pieceId: z.string().regex(/^[a-z0-9-]{3,32}$/),
  photo: z.string().max(MAX).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  consent: z.literal(true),
});

function on(): boolean {
  const env = (cloudflareContext()?.env ?? {}) as Record<string, unknown>;
  const flag = typeof env.TRYON_ON === "string" ? env.TRYON_ON : process.env.TRYON_ON;
  return flag === "1" && coreEnv() !== null;
}

export const GET = api("tryon", async () => json({ on: on() }));

export const POST = api("tryon", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (!on()) return json({ error: "Photo try-on is not set up yet." }, 503);
  if (await overLimit(req, "tryon")) return json({ error: "Too many tries. Wait a few minutes." }, 429);
  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > MAX + 200) return json({ error: "The photo is too large. Use one under 2.5 MB." }, 413);
  let parsed;
  try {
    const text = await req.text();
    if (text.length > MAX + 200) return json({ error: "The photo is too large. Use one under 2.5 MB." }, 413);
    parsed = Body.safeParse(JSON.parse(text));
  } catch {
    return json({ error: "The photo could not be read." }, 400);
  }
  if (!parsed.success) return json({ error: "Tick the box and choose a photo first." }, 400);
  if (!getProduct(parsed.data.pieceId)) return json({ error: "No such piece." }, 404);
  try {
    const r = await callCore<{ image?: string; error?: string }>(coreEnv()!, "/api/v1/tryon", parsed.data, req, 100_000);
    return json(r.data, r.status);
  } catch (err) {
    logLine("warn", { msg: "tryon failed", reason: err instanceof Error ? err.name : "unknown" }); // never the photo
    return json({ error: "Could not make the picture just now. Try again in a minute." }, 503);
  }
});
