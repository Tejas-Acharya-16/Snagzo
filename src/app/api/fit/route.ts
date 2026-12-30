import { z } from "zod";
import { getProduct, sizesOf } from "@/lib/products";
import { fitFor, LIMITS, type FitResult } from "@/lib/fit";
import { api, json, logLine, overLimit, readBody, sameOrigin } from "@/lib/server/http";
import { callCore, coreEnv } from "@/lib/server/core";

/**
 * Fit Studio. The Java Commerce Core answers when it is awake; otherwise the Worker's copy of the same engine
 * (checked against the same vectors) answers at once. Height and weight are not stored or logged anywhere.
 */
const FitBody = z.object({
  pieceId: z.string().regex(/^[a-z0-9-]{3,32}$/),
  heightCm: z.number().min(LIMITS.minHeight).max(LIMITS.maxHeight),
  weightKg: z.number().min(LIMITS.minWeight).max(LIMITS.maxWeight),
  shape: z.enum(["male", "female"]),
  prefer: z.enum(["snug", "regular", "relaxed", "oversized"]).default("regular"),
});

const CORE_TIMEOUT_MS = 1500;

export const POST = api("fit", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "fit")) return json({ error: "Too many requests. Wait a minute." }, 429);
  const body = await readBody(req, FitBody);
  if (!body.ok) return body.res;
  const b = body.data;
  const piece = getProduct(b.pieceId);
  if (!piece) return json({ error: "No such piece." }, 404);

  const env = coreEnv();
  if (env) {
    try {
      const r = await callCore<FitResult>(env, "/api/v1/fit", b, req, CORE_TIMEOUT_MS);
      if (r.status === 200) return json({ ...r.data, source: "core" });
      logLine("warn", { msg: "core fit refused", status: r.status });
    } catch (err) {
      logLine("info", { msg: "core fit fallback", reason: err instanceof Error ? err.name : "unknown" });
    }
  }
  const sizes = sizesOf(piece);
  const result = fitFor(piece, sizes, b.heightCm, b.weightKg, b.shape, b.prefer, process.env.SNAGZO_CATALOG_VERSION ?? "local");
  return json({ ...result, source: "edge" });
});
