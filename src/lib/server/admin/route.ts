import "server-only";
import type { z } from "zod";
import { json, sameOrigin } from "@/lib/server/http";
import { adminFromRequest } from "./guard";
import type { AdminUser } from "./auth";

/** Admin API routes: our own pages only, signed-in admins only. A 401 tells the page to reload, which renews the session. */
export async function adminCheck(req: Request): Promise<{ ok: true; user: AdminUser } | { ok: false; res: Response }> {
  if (req.method !== "GET" && !sameOrigin(req)) return { ok: false, res: json({ error: "Not allowed." }, 403) };
  const user = await adminFromRequest();
  if (!user) return { ok: false, res: json({ error: "Please sign in again." }, 401) };
  return { ok: true, user };
}

/** Like readBody, for the listing form, which carries photos (up to 8 x 700 KB as base64). */
export async function readLarge<T extends z.ZodTypeAny>(req: Request, schema: T, max = 8 * 1024 * 1024):
  Promise<{ ok: true; data: z.infer<T> } | { ok: false; res: Response }> {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return { ok: false, res: json({ error: "Send JSON." }, 415) };
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > max) return { ok: false, res: json({ error: "The photos are too large together. Use fewer photos." }, 413) };
  const text = await req.text();
  if (text.length > max) return { ok: false, res: json({ error: "The photos are too large together. Use fewer photos." }, 413) };
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, res: json({ error: "Bad JSON." }, 400) }; }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".") || "form"}: ${i.message}`);
    return { ok: false, res: json({ error: "Please check the form.", problems }, 400) };
  }
  return { ok: true, data: parsed.data };
}
